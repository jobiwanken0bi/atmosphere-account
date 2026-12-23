/**
 * Scoped rate limits for public API surfaces.
 *
 * `checkProxyAwareRateLimit` is a tiny in-memory token bucket, used by the
 * login picker and, through `withRateLimit`, the public read APIs. Each copy of
 * the site counts for itself, so it is a soft deterrent. Use
 * `checkDurableRateLimit` for high-risk flows that need shared enforcement
 * across copies. It falls back to the bucket when the database is down.
 *
 * The durable limiter intentionally uses a fixed window instead of a SQL token
 * bucket. It keeps the DB writes cheap and predictable while preserving the
 * same `{ ok, retryAfter }` response contract as the in-memory limiter.
 */
import { define } from "../utils.ts";
import { type DbClient, withDb } from "./db.ts";
import { reportIpSecret } from "./env.ts";
import {
  bestEffortCallerAddress,
  callerRequestIdentity,
} from "./proxy-client-key.ts";

/** Bucket capacity (max burst). */
const CAPACITY = 60;
/**
 * Refill window in milliseconds. The bucket refills linearly so a
 * caller making 1 req/sec sustains forever; bursts above CAPACITY
 * within REFILL_MS get a 429.
 */
const REFILL_MS = 60_000;

export interface RateLimitOptions {
  capacity?: number;
  refillMs?: number;
  scope?: string;
  now?: number;
  /** Count this account's requests, wherever they come from. */
  account?: string;
}

export interface DurableRateLimitOptions extends RateLimitOptions {
  withDb?: <T>(fn: (c: DbClient) => Promise<T>) => Promise<T>;
  fallbackToMemory?: boolean;
  keySecret?: string;
  proxySigningSecret?: string;
}

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfter: number };

interface Bucket {
  /** Tokens currently available (float; refills linearly). */
  tokens: number;
  /** Last time we refilled, ms since epoch. */
  last: number;
}

/**
 * A Map with a limit. Whoever calls moves to the newer half. Once that is full
 * the older half goes, so only callers who went quiet are forgotten, and no
 * call has to look for them.
 */
export class RecentCallers<T> {
  private newer = new Map<string, T>();
  private older = new Map<string, T>();

  constructor(private readonly limit = 100_000) {}

  get size(): number {
    return this.newer.size + this.older.size;
  }

  get(key: string): T | undefined {
    const value = this.newer.get(key) ?? this.older.get(key);
    if (value !== undefined) this.set(key, value);
    return value;
  }

  set(key: string, value: T): void {
    if (this.newer.size >= this.limit / 2 && !this.newer.has(key)) {
      this.older = this.newer;
      this.newer = new Map();
    }
    this.newer.set(key, value);
  }
}

const buckets = new RecentCallers<Bucket>();
/** When each caller the database has refused may try again. */
const refusals = new RecentCallers<number>();

/** Returns true if the request is allowed; false if it should be rejected. */
function take(
  key: string,
  now: number,
  capacity: number,
  refillMs: number,
): boolean {
  let b = buckets.get(key);
  if (!b) {
    b = { tokens: capacity, last: now };
    buckets.set(key, b);
  } else {
    const elapsed = now - b.last;
    if (elapsed > 0) {
      b.tokens = Math.min(
        capacity,
        b.tokens + (elapsed / refillMs) * capacity,
      );
      b.last = now;
    }
  }
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

/**
 * Best-effort caller address. Without one, everybody shares a bucket, which is
 * fine for "soft" limiting.
 */
function callerIp(req: Request): string {
  return bestEffortCallerAddress(req.headers);
}

export function checkRateLimit(
  req: Request,
  options: RateLimitOptions = {},
): RateLimitResult {
  const capacity = positiveInteger(options.capacity, CAPACITY);
  const refillMs = positiveInteger(options.refillMs, REFILL_MS);
  const scope = options.scope ?? "default";
  const key = `${scope}:${callerIp(req)}`;
  const now = options.now ?? Date.now();
  if (take(key, now, capacity, refillMs)) return { ok: true };
  return { ok: false, retryAfter: Math.ceil(refillMs / 1000) };
}

export async function checkDurableRateLimit(
  req: Request,
  options: DurableRateLimitOptions = {},
): Promise<RateLimitResult> {
  const capacity = positiveInteger(options.capacity, CAPACITY);
  const refillMs = positiveInteger(options.refillMs, REFILL_MS);
  const scope = options.scope ?? "default";
  const now = options.now ?? Date.now();
  const identity = options.account ?? await callerRequestIdentity(req, {
    now,
    signingSecret: options.proxySigningSecret,
  });
  // Whoever sends the most requests is the one being refused, so don't let
  // those reach the database.
  const caller = `${scope}:${identity}`;
  const refusedUntil = refusals.get(caller) ?? 0;
  if (refusedUntil > now) return refusal(refusedUntil, now);
  const bucketKey = await durableBucketKey(
    scope,
    identity,
    options.keySecret ?? reportIpSecret(),
  );
  const run = options.withDb ?? withDb;
  try {
    const { count, resetAt } = await run((c) =>
      takeDurable(c, bucketKey, now, refillMs)
    );
    if (count <= capacity) return { ok: true };
    refusals.set(caller, resetAt);
    return refusal(resetAt, now);
  } catch {
    if (options.fallbackToMemory === false) {
      throw new Error("rate limit failed");
    }
    return take(caller, now, capacity, refillMs)
      ? { ok: true }
      : { ok: false, retryAfter: Math.ceil(refillMs / 1000) };
  }
}

function refusal(until: number, now: number): RateLimitResult {
  return { ok: false, retryAfter: Math.ceil((until - now) / 1000) };
}

export async function checkProxyAwareRateLimit(
  req: Request,
  options: RateLimitOptions & { proxySigningSecret?: string } = {},
): Promise<RateLimitResult> {
  const identity = options.account ?? await callerRequestIdentity(req, {
    now: options.now,
    signingSecret: options.proxySigningSecret,
  });
  const capacity = positiveInteger(options.capacity, CAPACITY);
  const refillMs = positiveInteger(options.refillMs, REFILL_MS);
  const scope = options.scope ?? "default";
  const now = options.now ?? Date.now();
  return take(`${scope}:${identity}`, now, capacity, refillMs)
    ? { ok: true }
    : { ok: false, retryAfter: Math.ceil(refillMs / 1000) };
}

export async function enforceDurableRateLimit(
  req: Request,
  options: DurableRateLimitOptions = {},
): Promise<Response | null> {
  const result = await checkDurableRateLimit(req, options);
  if (result.ok) return null;
  return new Response(JSON.stringify({ error: "rate_limited" }), {
    status: 429,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "retry-after": String(result.retryAfter),
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

async function durableBucketKey(
  scope: string,
  ip: string,
  secret: string,
): Promise<string> {
  const bytes = new TextEncoder().encode(`${secret}\n${scope}\n${ip}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return `${scope}:${b64url(digest.slice(0, 18))}`;
}

function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(
    /=+$/,
    "",
  );
}

/** Count this request and read the total in one step, so two at the same
 * moment can't both miss each other or be turned away for colliding. */
async function takeDurable(
  c: DbClient,
  bucketKey: string,
  now: number,
  windowMs: number,
): Promise<{ count: number; resetAt: number }> {
  const result = await c.execute({
    sql: `
      INSERT INTO rate_limit_bucket (bucket_key, count, reset_at, updated_at)
      VALUES (?, 1, ?, ?)
      ON CONFLICT (bucket_key) DO UPDATE SET
        count = CASE
          WHEN rate_limit_bucket.reset_at <= excluded.updated_at THEN 1
          ELSE rate_limit_bucket.count + 1
        END,
        reset_at = CASE
          WHEN rate_limit_bucket.reset_at <= excluded.updated_at
          THEN excluded.reset_at
          ELSE rate_limit_bucket.reset_at
        END,
        updated_at = excluded.updated_at
      RETURNING count, reset_at
    `,
    args: [bucketKey, now + windowMs, now],
  });
  const row = result.rows[0] as Record<string, unknown>;
  return { count: Number(row.count), resetAt: Number(row.reset_at) };
}

function positiveInteger(value: number | undefined, fallback: number): number {
  const parsed = Math.floor(value ?? fallback);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

// deno-lint-ignore no-explicit-any
type FreshHandler = (ctx: any) => Response | Promise<Response>;

/**
 * Wrap a Fresh handler with the soft rate limit. Use as:
 *
 *   GET: withRateLimit(async (ctx) => { ... })
 *
 * On 429 we return a small JSON body and a `Retry-After` header (in
 * seconds) so well-behaved clients can back off.
 */
export function withRateLimit<H extends FreshHandler>(
  handler: H,
  options: RateLimitOptions = {},
): H {
  return (async (ctx) => {
    const result = await checkProxyAwareRateLimit(ctx.req, options);
    if (!result.ok) {
      return new Response(
        JSON.stringify({ error: "rate_limited" }),
        {
          status: 429,
          headers: {
            "content-type": "application/json; charset=utf-8",
            // Suggest waiting a full window for capacity to refill;
            // callers can retry sooner since the bucket refills linearly.
            "retry-after": String(result.retryAfter),
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    return handler(ctx);
  }) as H;
}

// Re-export the Fresh `define` so callers don't need a second import
// when adding a new rate-limited endpoint.
export { define };
