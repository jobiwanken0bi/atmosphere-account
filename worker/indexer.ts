/**
 * Host record indexer. Fetch authoritative records from each host operator’s
 * PDS and persist the Jetstream cursor alongside the host registry.
 */
import { HOST_PROFILE_NSID, HOST_SERVICE_NSID } from "../lib/lexicons.ts";
import { getJetstreamCursor, setJetstreamCursor } from "../lib/registry.ts";
import { findPdsEndpoint, resolveDidDocument } from "../lib/identity.ts";
import { getRecordPublic, PublicRecordFetchError } from "../lib/pds.ts";
import { JETSTREAM_URL } from "../lib/env.ts";
import {
  releaseWorkerLease,
  renewWorkerLease,
  tryAcquireWorkerLease,
} from "../lib/worker-lease.ts";
import {
  markHostProtocolRecordDeleted,
  upsertHostProtocolRecord,
} from "../lib/host-record-indexing.ts";
import {
  jetstreamDisconnectReason,
  nextReconnectFailureCount,
  reconnectDelayMs,
  reconnectLogDecision,
  type ReconnectLogLevel,
} from "../lib/reconnect-backoff.ts";

interface JetstreamCommit {
  rev: string;
  operation: "create" | "update" | "delete";
  collection: string;
  rkey: string;
  record?: Record<string, unknown>;
  cid?: string;
}

interface JetstreamEvent {
  did: string;
  time_us: number;
  kind: string;
  commit?: JetstreamCommit;
}

const COLLECTIONS: string[] = [HOST_PROFILE_NSID, HOST_SERVICE_NSID];
const CURSOR_PERSIST_INTERVAL_MS = 5_000;
const LEASE_NAME = "jetstream-indexer";
const LEASE_TTL_MS = 45_000;
const LEASE_RENEW_INTERVAL_MS = 15_000;
const DEFAULT_MAX_PENDING_EVENTS = 1_000;
const SUCCESS_TELEMETRY_INTERVAL_MS = 60_000;
const MAX_PENDING_EVENTS = jetstreamMaxPendingEvents(
  Deno.env.get("JETSTREAM_MAX_PENDING_EVENTS"),
);

class LeaseUnavailableError extends Error {
  constructor() {
    super("another indexer owns the Jetstream lease");
    this.name = "LeaseUnavailableError";
  }
}

class JetstreamDisconnectError extends Error {
  connectedForMs: number;

  constructor(message: string, connectedForMs: number) {
    super(message);
    this.name = "JetstreamDisconnectError";
    this.connectedForMs = connectedForMs;
  }
}

const workerId = crypto.randomUUID();
let shuttingDown = false;
let activeSocket: WebSocket | null = null;

function requestShutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("[indexer] received %s; shutting down", signal);
  try {
    activeSocket?.close(1000, "shutdown");
  } catch {
    // Already closed.
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  try {
    Deno.addSignalListener(signal, () => requestShutdown(signal));
  } catch {
    // Signal listeners are not available in every runtime.
  }
}

export interface IndexerIdentity {
  pdsUrl: string;
  handle: string | null;
}

interface IndexerIdentityCacheOptions {
  ttlMs: number;
  maxEntries: number;
  now?: () => number;
}

/**
 * Small LRU cache for DID documents used by the serial indexer.
 *
 * This deliberately does not serve an expired identity when refresh fails.
 * A stale PDS endpoint is not merely stale presentation data: after an account
 * migration it could make us read records from a host the DID no longer names.
 */
export class IndexerIdentityCache {
  private readonly values = new Map<
    string,
    { value: IndexerIdentity; expiresAt: number }
  >();
  private readonly inFlight = new Map<string, Promise<IndexerIdentity>>();
  private readonly now: () => number;

  constructor(private readonly options: IndexerIdentityCacheOptions) {
    this.now = options.now ?? (() => Date.now());
  }

  get(
    did: string,
    load: () => Promise<IndexerIdentity>,
  ): Promise<IndexerIdentity> {
    const cached = this.values.get(did);
    if (cached && cached.expiresAt > this.now()) {
      this.values.delete(did);
      this.values.set(did, cached);
      return Promise.resolve(cached.value);
    }
    if (cached) this.values.delete(did);

    const existingLoad = this.inFlight.get(did);
    if (existingLoad) return existingLoad;

    const refresh = load().then((value) => {
      this.set(did, value);
      return value;
    }).finally(() => {
      if (this.inFlight.get(did) === refresh) this.inFlight.delete(did);
    });
    this.inFlight.set(did, refresh);
    return refresh;
  }

  invalidate(did: string): void {
    this.values.delete(did);
  }

  private set(did: string, value: IndexerIdentity): void {
    const now = this.now();
    for (const [key, entry] of this.values) {
      if (entry.expiresAt <= now) this.values.delete(key);
    }
    if (
      !this.values.has(did) &&
      this.values.size >= this.options.maxEntries
    ) {
      const oldest = this.values.keys().next().value;
      if (oldest) this.values.delete(oldest);
    }
    this.values.delete(did);
    this.values.set(did, {
      value,
      expiresAt: now + this.options.ttlMs,
    });
  }
}

// Resolving a DID document yields both values used by the indexer. Keeping them
// together avoids a second PLC/did:web request for profile and host events.
const PDS_CACHE_TTL_MS = 30 * 60 * 1000;
const identityCache = new IndexerIdentityCache({
  ttlMs: PDS_CACHE_TTL_MS,
  maxEntries: 4_096,
});

export function jetstreamMaxPendingEvents(
  raw: string | null | undefined,
): number {
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return DEFAULT_MAX_PENDING_EVENTS;
  }
  return Math.min(parsed, 10_000);
}

export function jetstreamBacklogIsFull(
  pendingEvents: number,
  maxPendingEvents: number,
): boolean {
  return pendingEvents >= maxPendingEvents;
}

class HostBacklogError extends Error {}

/**
 * Jetstream includes identity and account events even on a filtered stream.
 * Track their timestamps without allocating queue entries. A checkpoint may
 * only pass a host commit once the serial handler has finished that commit.
 */
export class HostReplayCursor {
  private pending = 0;
  private latest: number;
  private processed: number;

  constructor(cursor: number | null, private readonly limit: number) {
    this.processed = this.latest = cursor ?? 0;
  }

  get checkpoint(): number {
    return this.processed;
  }

  accept(event: JetstreamEvent): boolean {
    const host = event.kind === "commit" && !!event.commit &&
      COLLECTIONS.includes(event.commit.collection);
    if (host) {
      if (jetstreamBacklogIsFull(this.pending, this.limit)) {
        throw new HostBacklogError("Host record backlog exceeded");
      }
      this.pending++;
    }
    if (event.time_us > this.latest) this.latest = event.time_us;
    if (!this.pending) this.processed = this.latest;
    return host;
  }

  /** Called in receive order, only after a successful host write. */
  complete(event: JetstreamEvent): void {
    this.pending--;
    if (!this.pending) this.processed = this.latest;
    else if (event.time_us > this.processed) this.processed = event.time_us;
  }
}

export interface IndexerFailureLogFields {
  kind:
    | "public_record_fetch"
    | "host_backlog"
    | "unexpected_error"
    | "unexpected_value";
  httpStatus: number | null;
}

export type IndexerSuccessOperation =
  | "host_upsert"
  | "host_delete";

export interface IndexerSuccessSummary {
  event: "indexer_success_batch";
  reason: "interval" | "shutdown";
  intervalMs: number;
  total: number;
  counts: Partial<Record<IndexerSuccessOperation, number>>;
}

/**
 * Aggregate routine successes so a busy relay does not turn one indexed record
 * into one paid log line. Failures and validation warnings remain immediate.
 */
export class IndexerSuccessBatch {
  private readonly counts = new Map<IndexerSuccessOperation, number>();
  private startedAt: number;

  constructor(private readonly now: () => number = () => Date.now()) {
    this.startedAt = now();
  }

  record(operation: IndexerSuccessOperation): void {
    this.counts.set(operation, (this.counts.get(operation) ?? 0) + 1);
  }

  drain(
    reason: IndexerSuccessSummary["reason"],
  ): IndexerSuccessSummary | null {
    const drainedAt = this.now();
    const entries = [...this.counts.entries()].sort(([a], [b]) =>
      a.localeCompare(b)
    );
    this.counts.clear();
    const intervalMs = Math.max(0, drainedAt - this.startedAt);
    this.startedAt = drainedAt;
    if (entries.length === 0) return null;
    return {
      event: "indexer_success_batch",
      reason,
      intervalMs,
      total: entries.reduce((total, [, count]) => total + count, 0),
      counts: Object.fromEntries(entries),
    };
  }
}

const successBatch = new IndexerSuccessBatch();

function recordIndexerSuccess(operation: IndexerSuccessOperation): void {
  successBatch.record(operation);
}

function flushIndexerSuccesses(
  reason: IndexerSuccessSummary["reason"],
): void {
  const summary = successBatch.drain(reason);
  if (summary) console.log(JSON.stringify(summary));
}

export function indexerFailureLogFields(
  error: unknown,
): IndexerFailureLogFields {
  if (error instanceof HostBacklogError) {
    return { kind: "host_backlog", httpStatus: null };
  }
  if (error instanceof PublicRecordFetchError) {
    const httpStatus = Number.isInteger(error.status) &&
        error.status >= 100 && error.status <= 599
      ? error.status
      : null;
    return { kind: "public_record_fetch", httpStatus };
  }
  return {
    kind: error instanceof Error ? "unexpected_error" : "unexpected_value",
    httpStatus: null,
  };
}

function handleFromDidDocument(
  doc: { alsoKnownAs?: string[] },
): string | null {
  const aka = (doc.alsoKnownAs ?? []).find((u) => u.startsWith("at://"));
  return aka ? aka.slice("at://".length) : null;
}

async function resolveIndexerIdentity(did: string): Promise<{
  pdsUrl: string;
  handle: string | null;
}> {
  return await identityCache.get(did, async () => {
    const doc = await resolveDidDocument(did);
    return {
      pdsUrl: findPdsEndpoint(doc),
      handle: handleFromDidDocument(doc),
    };
  });
}

/**
 * Fetch a record through a cached DID identity, refreshing the DID document
 * once when the cached PDS reports a permanent miss or returns a record that
 * differs from the historical Jetstream CID. Account migrations can leave a
 * previously cached PDS behind; accepting its result could advance the cursor
 * without indexing the record from the new PDS.
 *
 * A CID mismatch is only an identity-refresh signal, not a fatal integrity
 * error: the current PDS may legitimately contain a newer revision by the time
 * this event is processed. Once a fresh DID resolution confirms the endpoint,
 * its current record is authoritative.
 */
export async function fetchIndexerRecordWithIdentityRefresh<T>(
  resolveIdentity: (forceRefresh: boolean) => Promise<IndexerIdentity>,
  fetchRecord: (pdsUrl: string) => Promise<T | null>,
  isExpectedRecord: (record: T) => boolean = () => true,
): Promise<{ identity: IndexerIdentity; record: T } | null> {
  const identity = await resolveIdentity(false);
  let firstRecord: T | null = null;
  let firstError: unknown;
  try {
    firstRecord = await fetchRecord(identity.pdsUrl);
    if (firstRecord !== null && isExpectedRecord(firstRecord)) {
      return { identity, record: firstRecord };
    }
  } catch (err) {
    if (!isRefreshableIdentityMiss(err)) throw err;
    firstError = err;
  }

  const refreshedIdentity = await resolveIdentity(true);
  if (refreshedIdentity.pdsUrl === identity.pdsUrl) {
    if (firstError !== undefined) throw firstError;
    return firstRecord === null
      ? null
      : { identity: refreshedIdentity, record: firstRecord };
  }

  const record = await fetchRecord(refreshedIdentity.pdsUrl);
  return record === null ? null : { identity: refreshedIdentity, record };
}

async function fetchIndexerRecord(
  did: string,
  collection: string,
  rkey: string,
  expectedCid?: string,
): Promise<
  {
    identity: IndexerIdentity;
    record: NonNullable<Awaited<ReturnType<typeof getRecordPublic>>>;
  } | null
> {
  return await fetchIndexerRecordWithIdentityRefresh(
    async (forceRefresh) => {
      if (forceRefresh) identityCache.invalidate(did);
      return await resolveIndexerIdentity(did);
    },
    (pdsUrl) => getRecordPublic(pdsUrl, did, collection, rkey),
    (record) => !expectedCid || record.cid === expectedCid,
  );
}

function recordUri(event: JetstreamEvent): string | null {
  const commit = event.commit;
  return commit
    ? `at://${event.did}/${commit.collection}/${commit.rkey}`
    : null;
}

async function handleHostProtocolEvent(event: JetstreamEvent): Promise<void> {
  const commit = event.commit;
  if (!commit) return;
  const uri = recordUri(event);
  if (!uri) return;

  if (commit.operation === "delete") {
    await markHostProtocolRecordDeleted(uri);
    recordIndexerSuccess("host_delete");
    return;
  }

  const result = await fetchIndexerRecord(
    event.did,
    commit.collection,
    commit.rkey,
    commit.cid,
  );
  if (!result) return;
  const { identity, record: fetched } = result;

  const parsed = await upsertHostProtocolRecord({
    uri,
    cid: fetched.cid,
    collection: commit.collection,
    repoDid: event.did,
    rkey: commit.rkey,
    authorHandle: identity.handle ?? event.did,
    value: fetched.value,
  });
  if (parsed) {
    recordIndexerSuccess("host_upsert");
  } else {
    console.warn("[indexer] invalid host record %s", uri);
  }
}

function isRefreshableIdentityMiss(
  err: unknown,
): err is PublicRecordFetchError {
  return err instanceof PublicRecordFetchError && err.status >= 400 &&
    err.status < 500 && ![408, 425, 429].includes(err.status);
}

async function processEvent(event: JetstreamEvent): Promise<void> {
  if (event.kind !== "commit" || !event.commit) return;
  const collection = event.commit.collection;
  try {
    if (COLLECTIONS.includes(collection)) await handleHostProtocolEvent(event);
  } catch (err) {
    const failure = indexerFailureLogFields(err);
    console.error(
      "[indexer] handler failed collection=%s error_kind=%s http_status=%s",
      COLLECTIONS.includes(collection) ? collection : "unknown",
      failure.kind,
      failure.httpStatus ?? "none",
    );
    throw err;
  }
}

export function buildJetstreamUrl(cursor: number | null): string {
  const url = new URL(JETSTREAM_URL);
  for (const c of COLLECTIONS) {
    url.searchParams.append("wantedCollections", c);
  }
  if (cursor !== null) {
    url.searchParams.set("cursor", String(cursor));
  }
  return url.toString();
}

async function runOnce(logConnectionLifecycle: boolean): Promise<never> {
  const acquired = await tryAcquireWorkerLease(
    LEASE_NAME,
    workerId,
    LEASE_TTL_MS,
  );
  if (!acquired) throw new LeaseUnavailableError();

  const cursor = await getJetstreamCursor();
  const url = buildJetstreamUrl(cursor);
  if (logConnectionLifecycle) {
    console.log("[indexer] connecting as %s to %s", workerId, url);
  }

  const ws = new WebSocket(url);
  activeSocket = ws;
  const progress = new HostReplayCursor(cursor, MAX_PENDING_EVENTS);
  let lastSavedCursor = cursor ?? 0;
  let saving: Promise<void> | null = null;
  // One write at a time. A slow database must not stall WebSocket intake
  // or queue a promise for every unrelated account on the network.
  const saveTimer = setInterval(() => {
    const checkpoint = progress.checkpoint;
    if (saving || checkpoint <= lastSavedCursor) return;
    saving = setJetstreamCursor(checkpoint)
      .then(() => {
        lastSavedCursor = checkpoint;
      })
      .catch(() => console.warn("[indexer] cursor persist failed"))
      .finally(() => {
        saving = null;
      });
  }, CURSOR_PERSIST_INTERVAL_MS);
  let renewTimer: ReturnType<typeof setInterval> | undefined;
  let connectedAt: number | null = null;
  let processingQueue = Promise.resolve();

  try {
    return await new Promise<never>((_, reject) => {
      let stopped = false;

      const stopWithError = (err: unknown) => {
        if (stopped) return;
        stopped = true;
        try {
          ws.close(4000, "handler error");
        } catch {
          // The socket may already be closed.
        }
        reject(err instanceof Error ? err : new Error(String(err)));
      };

      renewTimer = setInterval(() => {
        renewWorkerLease(LEASE_NAME, workerId, LEASE_TTL_MS).then((ok) => {
          if (!ok) stopWithError(new Error("lost Jetstream worker lease"));
        }).catch(stopWithError);
      }, LEASE_RENEW_INTERVAL_MS);

      ws.addEventListener("open", () => {
        connectedAt = Date.now();
        if (logConnectionLifecycle) console.log("[indexer] connected");
      });
      ws.addEventListener("message", (msg) => {
        if (stopped) return;
        let event: JetstreamEvent;
        try {
          event = JSON.parse(String(msg.data)) as JetstreamEvent;
          if (!progress.accept(event)) return;
        } catch (err) {
          stopWithError(err);
          return;
        }
        processingQueue = processingQueue.then(async () => {
          if (stopped) return;
          await processEvent(event);
          progress.complete(event);
        }).catch((err) => {
          const failure = indexerFailureLogFields(err);
          console.error(
            "[indexer] message failed error_kind=%s http_status=%s",
            failure.kind,
            failure.httpStatus ?? "none",
          );
          stopWithError(err);
        });
      });
      ws.addEventListener("close", (ev) => {
        if (stopped) return;
        stopped = true;
        reject(
          new JetstreamDisconnectError(
            `websocket closed (${ev.code}${ev.reason ? `: ${ev.reason}` : ""})`,
            connectedAt == null ? 0 : Date.now() - connectedAt,
          ),
        );
      });
      ws.addEventListener("error", (ev) => {
        if (stopped) return;
        stopped = true;
        reject(
          new JetstreamDisconnectError(
            `websocket transport error: ${
              (ev as ErrorEvent).message || "unknown"
            }`,
            connectedAt == null ? 0 : Date.now() - connectedAt,
          ),
        );
      });
    });
  } finally {
    clearInterval(saveTimer);
    if (renewTimer !== undefined) clearInterval(renewTimer);
    if (activeSocket === ws) activeSocket = null;
    // Do not release the distributed lease while an event that already began
    // may still be writing. Queued events become no-ops once `stopped` is set.
    await processingQueue.catch(() => {});
    await saving;
    await releaseWorkerLease(LEASE_NAME, workerId).catch(() => {
      console.warn("[indexer] lease release failed");
    });
  }
}

async function main(): Promise<void> {
  let consecutiveFailures = 0;
  let lastReconnectLoggedAt: number | null = null;
  let lastReconnectLogLevel: ReconnectLogLevel | null = null;
  let suppressedReconnects = 0;
  const successTimer = setInterval(
    () => flushIndexerSuccesses("interval"),
    SUCCESS_TELEMETRY_INTERVAL_MS,
  );
  try {
    while (!shuttingDown) {
      let retryDelayMs = reconnectDelayMs(Math.max(1, consecutiveFailures));
      try {
        await runOnce(consecutiveFailures === 0);
      } catch (err) {
        if (shuttingDown) break;
        if (err instanceof LeaseUnavailableError) {
          // A short overlap is normal during a rolling deployment while the
          // previous replica's renewable lease expires. It is useful rollout
          // telemetry, but not an operational warning by itself.
          console.info("[indexer] %s; retrying soon", err.message);
          consecutiveFailures = 0;
        } else if (err instanceof JetstreamDisconnectError) {
          consecutiveFailures = nextReconnectFailureCount({
            previous: consecutiveFailures,
            connectedForMs: err.connectedForMs,
          });
          retryDelayMs = reconnectDelayMs(consecutiveFailures);
          const now = Date.now();
          const decision = reconnectLogDecision({
            consecutiveFailures,
            connectedForMs: err.connectedForMs,
            now,
            lastLoggedAt: lastReconnectLoggedAt,
            lastLevel: lastReconnectLogLevel,
          });
          if (decision.shouldLog) {
            const message = `[indexer] Jetstream disconnected reason=${
              jetstreamDisconnectReason(err.message)
            } connection_ms=${err.connectedForMs} consecutive_failures=${consecutiveFailures} reconnect_delay_ms=${retryDelayMs} suppressed_reconnects=${suppressedReconnects}`;
            if (decision.level === "error") console.error("%s", message);
            else console.info("%s", message);
            lastReconnectLoggedAt = now;
            suppressedReconnects = 0;
          } else {
            suppressedReconnects += 1;
          }
          lastReconnectLogLevel = decision.level;
        } else {
          consecutiveFailures = Math.min(11, consecutiveFailures + 1);
          retryDelayMs = reconnectDelayMs(consecutiveFailures);
          const failure = indexerFailureLogFields(err);
          console.error(
            "[indexer] worker failed error_kind=%s http_status=%s",
            failure.kind,
            failure.httpStatus ?? "none",
          );
        }
      }
      if (shuttingDown) break;
      await new Promise((r) => setTimeout(r, retryDelayMs));
    }
  } finally {
    clearInterval(successTimer);
    flushIndexerSuccesses("shutdown");
  }
  await releaseWorkerLease(LEASE_NAME, workerId).catch(() => {});
  console.log("[indexer] stopped");
}

if (import.meta.main) {
  await main();
}
