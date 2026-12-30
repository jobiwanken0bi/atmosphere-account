/**
 * atproto OAuth confidential web client. Implements PAR + PKCE + DPoP +
 * private_key_jwt client authentication per the atproto OAuth spec.
 *
 * https://atproto.com/specs/oauth
 *
 * Usage from routes:
 *   - startLogin(handle)         -> redirect URL + state/browser binding
 *   - completeCallback(...)      -> session bound to a DID
 *   - getValidSession(did)       -> tokens (auto-refreshes if needed)
 *   - authedFetch(did, url, init) -> calls PDS with DPoP-bound access token
 *   - giveBackLogin(session)     -> tells the host we no longer need it
 *
 * Stores all flow + session state in Turso.
 */
import { type DbClient, withDb as withAnyDb } from "./db.ts";
import {
  generateEs256KeyPair,
  importEs256PrivateKey,
  loadSigningKey,
  publicJwkOnly,
  randomB64u,
  sha256B64u,
  signEs256,
} from "./jose.ts";
import {
  assertPublicHost,
  type AuthServerMetadata,
  discoverAccountCreationAuthServer,
  discoverAuthServer,
  hostFetch,
  normalizeServiceEndpoint,
  resolveIdentity,
} from "./identity.ts";
import { lookUpHost, lookUpIdentity } from "./login-lookup.ts";
import { within } from "./short-memory.ts";
import {
  ATPROTO_FETCH_TIMEOUT_MS,
  clientId as defaultMetadataClientId,
  IS_DEV,
  OAUTH_KID,
  OAUTH_PREVIOUS_KID,
  OAUTH_PREVIOUS_PRIVATE_JWK,
  OAUTH_PRIVATE_JWK,
  redirectUri as defaultRedirectUri,
} from "./env.ts";
import {
  assertCurrentOAuthScope,
  DEFAULT_OAUTH_SCOPE,
  hasOAuthCapabilities,
  IDENTITY_OAUTH_SCOPE,
  inheritedScopeForCapabilities,
  type OAuthCapability,
  scopeCoversScope,
  scopeForCapabilities,
  scopeSafelyCoversScope,
  scopeTokens,
} from "./oauth-scopes.ts";
import type { OAuthAction } from "./oauth-action.ts";
import { hasValidLoginSelectionContinuationBinding } from "./oauth-continuation.ts";
import { oauthFlowTtlSec } from "./oauth-flow-binding.ts";
import { readResponseTextWithLimit } from "./security.ts";
import { OAuthStateCleanup } from "./oauth-state-cleanup.ts";
import { openFromStorage, sealForStorage } from "./secret-storage.ts";
import {
  atHost,
  DatabaseUnavailableError,
  logOAuthFailure,
} from "./oauth-failure.ts";
import { releaseWorkerLease, tryAcquireWorkerLease } from "./worker-lease.ts";

const ACCESS_TOKEN_REFRESH_THRESHOLD_MS = 60 * 1000;
const IDENTITY_RECHECK_INTERVAL_MS = 10 * 60 * 1000;
const MAX_OAUTH_SERVER_RESPONSE_BYTES = 64 * 1024;
/** Room for the longest way back we accept. Only a host can go over this. */
const MAX_STORED_FLOW_CHARS = 32_000;
/** Over before the login screen stops waiting. */
const START_DEADLINE_MS = 10_000;
/** How much of that an earlier login may take up. */
const EXISTING_GRANT_MS = 3_000;
const MOST_NONCES = 1_000;
const oauthStateCleanup = new OAuthStateCleanup((did, serialized) => {
  void giveBackStoredLogin(did, serialized);
});

export class OAuthNotConfiguredError extends Error {
  constructor() {
    super(
      "OAuth is not configured. Set OAUTH_PRIVATE_JWK and OAUTH_KID (run `deno task gen:oauth-key`).",
    );
    this.name = "OAuthNotConfiguredError";
  }
}

export interface OAuthClientOptions {
  clientId?: string;
  redirectUri?: string;
  scope?: string;
  /** Allowlisted product capabilities attached to the action that started
   * authorization. Existing granted scopes are retained during upgrades. */
  capabilities?: readonly OAuthCapability[];
  /** Defaults to true for capability-driven site authorization. The hosted
   * login picker sets an explicit identity-only scope and does not use this. */
  preserveExistingScopes?: boolean;
  persistSession?: boolean;
  continuation?: "login_selection";
  /** Restore the alternate-account chooser if authorization is interrupted. */
  chooseAnotherAccount?: boolean;
  /** Context retained only to explain a partial/conflicting grant on retry. */
  action?: OAuthAction;
  targetName?: string;
}

interface OAuthClientConfig {
  metadataClientId: string;
  redirectUri: string;
  scope: string;
}

function shouldPersistOAuthSession(
  requested: boolean | undefined,
  continuation: "login_selection" | undefined,
): boolean {
  return requested !== false && continuation !== "login_selection";
}

export function shouldPersistOAuthSessionForTest(
  requested: boolean | undefined,
  continuation: "login_selection" | undefined,
): boolean {
  return shouldPersistOAuthSession(requested, continuation);
}

function persistentExistingSessionPolicy(
  capabilities: readonly OAuthCapability[] | undefined,
  persistSession: boolean,
  preserveExistingScopes: boolean | undefined,
): { validateForReplacement: boolean; unionValidScope: boolean } {
  const addsProductCapability =
    capabilities?.some((capability) => capability !== "identity") ?? false;
  return {
    // Even an identity-only callback needs a baseline for replacing the exact
    // stale row it observed. Otherwise downgrade protection can retain a
    // revoked broader grant forever.
    validateForReplacement: persistSession,
    // Identity-only login stays truly identity-only. Existing scopes are
    // carried forward solely for product-capability upgrades.
    unionValidScope: persistSession && addsProductCapability &&
      preserveExistingScopes !== false,
  };
}

export function persistentExistingSessionPolicyForTest(
  capabilities: readonly OAuthCapability[] | undefined,
  persistSession: boolean,
  preserveExistingScopes: boolean | undefined,
): { validateForReplacement: boolean; unionValidScope: boolean } {
  return persistentExistingSessionPolicy(
    capabilities,
    persistSession,
    preserveExistingScopes,
  );
}

function oauthClientConfig(
  options: OAuthClientOptions | null = null,
): OAuthClientConfig {
  return {
    metadataClientId: options?.clientId ?? defaultMetadataClientId(),
    redirectUri: options?.redirectUri ?? defaultRedirectUri(),
    scope: options?.scope ?? DEFAULT_OAUTH_SCOPE,
  };
}

function isLoopbackRedirectUri(uri: string): boolean {
  if (!IS_DEV) return false;
  try {
    const url = new URL(uri);
    return url.protocol === "http:" &&
      (url.hostname === "127.0.0.1" || url.hostname === "::1" ||
        url.hostname === "[::1]");
  } catch {
    return false;
  }
}

function isPublicLocalhostOAuthClient(config: OAuthClientConfig): boolean {
  return isLoopbackRedirectUri(config.redirectUri);
}

function isPublicLocalhostOAuthClientId(clientId: string): boolean {
  try {
    const id = new URL(clientId);
    return id.protocol === "http:" && id.hostname === "localhost";
  } catch {
    return false;
  }
}

function oauthClientId(config: OAuthClientConfig): string {
  if (!isPublicLocalhostOAuthClient(config)) return config.metadataClientId;

  /**
   * AT Protocol has a special development-only client_id escape hatch:
   * `http://localhost` with no port/path, plus query params declaring
   * redirect URI and scope. The redirect URI itself should be loopback IP
   * based (`127.0.0.1`) to satisfy RFC 8252.
   *
   * This is a public/native OAuth client, so PAR and token requests must not
   * include private_key_jwt client assertions in this mode.
   */
  const id = new URL("http://localhost/");
  id.searchParams.set("redirect_uri", config.redirectUri);
  id.searchParams.set("scope", config.scope);
  return id.toString();
}

export function isOAuthConfigured(
  options: OAuthClientOptions | null = null,
): boolean {
  const config = oauthClientConfig(options);
  return isPublicLocalhostOAuthClient(config) ||
    !!(OAUTH_PRIVATE_JWK && OAUTH_KID);
}

function ensureConfigured(options: OAuthClientOptions | null = null): void {
  if (!isOAuthConfigured(options)) throw new OAuthNotConfiguredError();
}

/**
 * Intent carried through the OAuth dance — tells the callback whether
 * the user clicked a generic "Sign in" CTA (default = user account) or
 * a "Submit your project" CTA (= project account). The callback uses
 * this to auto-classify a freshly-signed-in DID instead of bouncing
 * the user through a separate chooser screen.
 *
 * If the DID already has a type assigned, the intent is ignored.
 */
export type SignInIntent = "user" | "project";

interface FlowState {
  state: string;
  /** Hash of the secret held only by the browser that initiated this state. */
  browserBindingHash: string;
  pkceVerifier: string;
  dpopPrivateJwk: JsonWebKey;
  dpopPublicJwk: JsonWebKey;
  oauthClientId?: string;
  clientKid?: string;
  redirectUri?: string;
  scope?: string;
  requiredScope?: string;
  capabilities?: OAuthCapability[];
  /** Hash of an unusable stored session observed when this upgrade began.
   * A sufficient callback may replace that exact stale row without allowing
   * an unrelated concurrent authorization to be overwritten. */
  replaceableSessionHash?: string;
  persistSession?: boolean;
  asMeta: AuthServerMetadata;
  did?: string;
  handle?: string;
  pdsUrl: string;
  prompt?: "create";
  continuation?: "login_selection";
  chooseAnotherAccount?: boolean;
  returnTo?: string;
  intent?: SignInIntent;
  action?: OAuthAction;
  targetName?: string;
  asNonce?: string;
  /** Someone has already come back with this one. */
  used?: true;
}

export interface SessionData {
  did: string;
  handle: string;
  pdsUrl: string;
  asIssuer: string;
  /** Exact OAuth client_id that received this refresh token. Older rows were
   * issued by the site's default client before per-origin clients existed. */
  oauthClientId?: string;
  /** Which of our keys this login was made with. Hosts won't take another. */
  clientKid?: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // ms epoch
  dpopPrivateJwk: JsonWebKey;
  dpopPublicJwk: JsonWebKey;
  asNonce?: string;
  pdsNonce?: string;
  identityCheckedAt?: number;
  /** Actual scopes returned by the authorization server. Rows created before
   * progressive authorization omit this field. Those grants are treated as
   * identity-only because older picker flows could also request `atproto`
   * alone; a write action will safely request a one-time upgrade. */
  scope?: string;
}

/* ---------------- DPoP ---------------- */

interface DpopProofOptions {
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
  htm: string;
  htu: string;
  nonce?: string;
  accessToken?: string;
}

/** RFC 9449 binds a proof to the request URI without query or fragment. */
export function normalizeDpopHtu(value: string): string {
  const url = new URL(value);
  url.search = "";
  url.hash = "";
  return url.toString();
}

async function buildDpopProof(opts: DpopProofOptions): Promise<string> {
  const privateKey = await importEs256PrivateKey(opts.privateJwk);
  const payload: Record<string, unknown> = {
    jti: randomB64u(16),
    htm: opts.htm,
    htu: normalizeDpopHtu(opts.htu),
    iat: Math.floor(Date.now() / 1000),
  };
  if (opts.nonce) payload.nonce = opts.nonce;
  if (opts.accessToken) payload.ath = await sha256B64u(opts.accessToken);
  return signEs256({
    header: { typ: "dpop+jwt", jwk: publicJwkOnly(opts.publicJwk) },
    payload,
    privateKey,
  });
}

/* ---------------- Client assertion (private_key_jwt) ---------------- */

async function buildClientAssertion(
  audience: string,
  clientId: string,
  loginKid: string | undefined,
): Promise<string> {
  if (isPublicLocalhostOAuthClientId(clientId)) {
    throw new Error("local OAuth client does not use client assertions");
  }
  if (!OAUTH_PRIVATE_JWK || !OAUTH_KID) throw new OAuthNotConfiguredError();
  // A login that doesn't name its key is from before we wrote that down.
  const usePrevious = OAUTH_PREVIOUS_PRIVATE_JWK && OAUTH_PREVIOUS_KID &&
    (!loginKid || loginKid === OAUTH_PREVIOUS_KID);
  const privateKey = usePrevious
    ? await loadSigningKey(
      "OAUTH_PREVIOUS_PRIVATE_JWK",
      OAUTH_PREVIOUS_PRIVATE_JWK!,
    )
    : await loadSigningKey("OAUTH_PRIVATE_JWK", OAUTH_PRIVATE_JWK);
  const iat = Math.floor(Date.now() / 1000);
  return signEs256({
    header: { kid: usePrevious ? OAUTH_PREVIOUS_KID : OAUTH_KID },
    payload: {
      iss: clientId,
      sub: clientId,
      aud: audience,
      jti: randomB64u(16),
      iat,
      exp: iat + 300,
    },
    privateKey,
  });
}

/* ---------------- DB-backed flow + session storage ---------------- */

/** Says when it was the database, so a login never blames the host for it. */
async function withDb<T>(fn: (c: DbClient) => Promise<T>): Promise<T> {
  try {
    return await withAnyDb(fn);
  } catch {
    throw new DatabaseUnavailableError();
  }
}

async function saveFlowState(state: FlowState): Promise<void> {
  const sealed = await sealForStorage(`oauth_state:${state.state}`, state);
  if (sealed.length > MAX_STORED_FLOW_CHARS) {
    throw new Error("PAR response left too much to save");
  }
  const expiresAt = Date.now() +
    oauthFlowTtlSec({ signup: state.prompt === "create" }) * 1000;
  await withDb(async (c) => {
    await c.execute({
      sql: `INSERT INTO oauth_state (key, value, expires_at) VALUES (?, ?, ?)`,
      args: [state.state, sealed, expiresAt],
    });
    await oauthStateCleanup.run(c);
  });
}

async function loadFlowState(
  stateKey: string,
): Promise<{ flow: FlowState; stored: string } | null> {
  return await withDb(async (c) => {
    const r = await c.execute({
      sql: `SELECT value, expires_at FROM oauth_state WHERE key = ?`,
      args: [stateKey],
    });
    if (r.rows.length === 0) return null;
    const row = r.rows[0] as Record<string, unknown>;
    if (Number(row.expires_at) < Date.now()) {
      await c.execute({
        sql: `DELETE FROM oauth_state WHERE key = ?`,
        args: [stateKey],
      });
      return null;
    }
    const stored = String(row.value);
    const flow = await openFromStorage<FlowState>(
      `oauth_state:${stateKey}`,
      stored,
    );
    return flow && { flow, stored };
  });
}

/**
 * Only one visit can use a login, even if two arrive together. The row stays
 * until it runs out, without its keys, to say where the other one should go.
 */
async function claimFlowState(
  { flow, stored }: { flow: FlowState; stored: string },
): Promise<boolean> {
  const used = await sealForStorage(`oauth_state:${flow.state}`, {
    ...flow,
    used: true,
    pkceVerifier: "",
    dpopPrivateJwk: {},
  });
  return await withDb(async (c) => {
    const result = await c.execute({
      sql: `UPDATE oauth_state SET value = ? WHERE key = ? AND value = ?`,
      args: [used, flow.state, stored],
    });
    return Number(result.rowsAffected ?? 0) === 1;
  });
}

interface StoredSession {
  /** Null when the row can't be read any more, so it's free to replace. */
  session: SessionData | null;
  serialized: string;
}

/** The exact text of the row each login was read from or saved to. Every seal
 * looks different, so this is what shows whether the row has changed since. */
const storedAs = new WeakMap<SessionData, string>();

export function sealSession(session: SessionData): Promise<string> {
  return sealForStorage(`oauth_session:${session.did}`, session);
}

async function loadStoredSession(did: string): Promise<StoredSession | null> {
  const serialized = await withDb(async (c) => {
    const r = await c.execute({
      sql: `SELECT value FROM oauth_session WHERE did = ?`,
      args: [did],
    });
    const row = r.rows[0] as Record<string, unknown> | undefined;
    return row ? String(row.value) : null;
  });
  if (serialized === null) return null;
  const session = await openFromStorage<SessionData>(
    `oauth_session:${did}`,
    serialized,
  );
  if (session) storedAs.set(session, serialized);
  return { session, serialized };
}

export async function loadSession(did: string): Promise<SessionData | null> {
  return (await loadStoredSession(did))?.session ?? null;
}

async function insertSessionIfAbsent(session: SessionData): Promise<boolean> {
  const sealed = await sealSession(session);
  return await withDb(async (c) => {
    const result = await c.execute({
      sql: `INSERT INTO oauth_session (did, value, expires_at)
         VALUES (?, ?, ?)
         ON CONFLICT(did) DO NOTHING`,
      args: [session.did, sealed, session.expiresAt],
    });
    return Number(result.rowsAffected ?? 0) === 1;
  });
}

async function replaceSessionIfUnchanged(
  session: SessionData,
  expectedSerialized: string | undefined,
): Promise<boolean> {
  if (!expectedSerialized) return false;
  const sealed = await sealSession(session);
  const replaced = await withDb(async (c) => {
    const result = await c.execute({
      sql: `UPDATE oauth_session
         SET value = ?, expires_at = ?
         WHERE did = ? AND value = ?`,
      args: [sealed, session.expiresAt, session.did, expectedSerialized],
    });
    return Number(result.rowsAffected ?? 0) === 1;
  });
  if (replaced) storedAs.set(session, sealed);
  return replaced;
}

async function deleteSessionIfUnchangedOnClient(
  c: {
    execute: (query: { sql: string; args: unknown[] }) => Promise<{
      rowsAffected?: number | bigint;
    }>;
  },
  did: string,
  expectedSerialized: string,
): Promise<boolean> {
  const result = await c.execute({
    sql: `DELETE FROM oauth_session WHERE did = ? AND value = ?`,
    args: [did, expectedSerialized],
  });
  return Number(result.rowsAffected ?? 0) === 1;
}

async function deleteSessionIfUnchanged(
  session: SessionData,
): Promise<boolean> {
  const expectedSerialized = storedAs.get(session);
  if (!expectedSerialized) return false;
  return await withDb(async (c) =>
    await deleteSessionIfUnchangedOnClient(
      c,
      session.did,
      expectedSerialized,
    )
  );
}

export async function deleteSessionIfUnchangedForTest(
  c: {
    execute: (query: { sql: string; args: unknown[] }) => Promise<{
      rowsAffected?: number | bigint;
    }>;
  },
  did: string,
  serialized: string,
): Promise<boolean> {
  return await deleteSessionIfUnchangedOnClient(c, did, serialized);
}

function oauthClientIdForSession(
  session: Pick<SessionData, "oauthClientId" | "scope">,
): string {
  if (session.oauthClientId) return session.oauthClientId;
  // Production's legacy default is the site metadata URL. In local loopback
  // mode the virtual client_id also embeds the granted scope, so retain it
  // when reconstructing the safest available default for an older row.
  return oauthClientId(oauthClientConfig({
    scope: grantedScopeForSession(session),
  }));
}

export function oauthClientIdForSessionForTest(session: SessionData): string {
  return oauthClientIdForSession(session);
}

function sameRefreshAuthorization(
  left: SessionData,
  right: SessionData,
): boolean {
  return left.refreshToken === right.refreshToken &&
    left.asIssuer === right.asIssuer &&
    oauthClientIdForSession(left) === oauthClientIdForSession(right) &&
    JSON.stringify(left.dpopPublicJwk) === JSON.stringify(right.dpopPublicJwk);
}

export function sameRefreshAuthorizationForTest(
  left: SessionData,
  right: SessionData,
): boolean {
  return sameRefreshAuthorization(left, right);
}

async function saveRefreshedSession(
  previous: SessionData,
  refreshed: SessionData,
): Promise<SessionData> {
  let expected = previous;
  let next = refreshed;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (await replaceSessionIfUnchanged(next, storedAs.get(expected))) {
      return next;
    }
    const current = await loadSession(previous.did);
    if (!current) {
      // They logged out meanwhile, so the new keys go back too.
      void giveBackLogin(refreshed);
      throw new Error("OAuth session was removed during refresh");
    }
    if (!sameRefreshAuthorization(current, previous)) {
      // A callback or another refresh installed newer authorization. Never
      // replace it with the result of this now-stale refresh request.
      return current;
    }
    expected = current;
    next = {
      ...current,
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken,
      expiresAt: refreshed.expiresAt,
      asNonce: refreshed.asNonce,
      scope: refreshed.scope,
      oauthClientId: refreshed.oauthClientId,
    };
  }
  return (await loadSession(previous.did)) ?? next;
}

type CallbackSessionSaveResult = "saved" | "narrower" | "conflict";

function classifySessionScopeReplacement(
  currentScope: string,
  incomingScope: string,
  capabilities: readonly OAuthCapability[] = [],
): "replace" | "narrower" | "conflict" {
  const retainedCurrentScope = inheritedScopeForCapabilities(
    currentScope,
    capabilities,
  );
  if (scopeSafelyCoversScope(incomingScope, retainedCurrentScope)) {
    return "replace";
  }
  if (scopeSafelyCoversScope(retainedCurrentScope, incomingScope)) {
    return "narrower";
  }
  return "conflict";
}

export function classifySessionScopeReplacementForTest(
  currentScope: string,
  incomingScope: string,
  capabilities: readonly OAuthCapability[] = [],
): "replace" | "narrower" | "conflict" {
  return classifySessionScopeReplacement(
    currentScope,
    incomingScope,
    capabilities,
  );
}

/**
 * Install a callback's token grant without letting two simultaneous upgrades
 * overwrite each other. The serialized row is the compare-and-swap version,
 * so this remains atomic on every supported database without a schema change.
 */
async function saveCallbackSession(
  session: SessionData,
  replaceableSessionHash?: string,
  capabilities: readonly OAuthCapability[] = [],
): Promise<CallbackSessionSaveResult> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await loadStoredSession(session.did);
    if (!current) {
      if (await insertSessionIfAbsent(session)) return "saved";
      continue;
    }
    if (
      !current.session ||
      (replaceableSessionHash &&
        await sha256B64u(current.serialized) === replaceableSessionHash)
    ) {
      if (await replaceSessionIfUnchanged(session, current.serialized)) {
        if (current.session) void giveBackLogin(current.session);
        return "saved";
      }
      continue;
    }
    const currentScope = grantedScopeForSession(current.session);
    const decision = classifySessionScopeReplacement(
      currentScope,
      session.scope ?? IDENTITY_OAUTH_SCOPE,
      capabilities,
    );
    if (decision === "replace") {
      if (await replaceSessionIfUnchanged(session, current.serialized)) {
        // Otherwise the host would list us once for every time they log in.
        void giveBackLogin(current.session);
        return "saved";
      }
      continue;
    }
    if (decision === "narrower") return "narrower";
    return "conflict";
  }
  // Sustained churn is handled like an incomparable grant: retain whichever
  // session won and ask the user to authorize the fresh union once more.
  return "conflict";
}

export function grantedScopeForSession(
  session: Pick<SessionData, "scope">,
): string {
  return session.scope?.trim() || IDENTITY_OAUTH_SCOPE;
}

interface ExistingScopeUpgradeGrant {
  session: SessionData | null;
  replaceableSessionHash?: string;
}

/**
 * Validate an existing authorization before carrying its scopes into a new
 * request. `getValidSession` may refresh the row but never calls startLogin,
 * so this does not recurse through OAuth initiation.
 *
 * If the exact row remains unusable, retain only a hash in the flow. A later
 * sufficient callback may replace that stale baseline, while a concurrent
 * callback that installs a different row remains protected by the hash.
 */
async function existingGrantForScopeUpgrade(
  did: string,
): Promise<ExistingScopeUpgradeGrant> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = await loadStoredSession(did).catch(() => null);
    if (!before) return { session: null };
    // If another server stopped while renewing this, nobody can use it for a
    // while. That shouldn't stop a new login.
    const valid = await within(
      getValidSession(did, { quiet: true }),
      EXISTING_GRANT_MS,
    ).catch(() => null);
    if (valid) return { session: valid };
    const after = await loadStoredSession(did).catch(() => null);
    if (!after) return { session: null };
    if (after.serialized === before.serialized) {
      return {
        session: null,
        replaceableSessionHash: await sha256B64u(after.serialized),
      };
    }
  }
  // Sustained concurrent churn is not a safe source for a scope union.
  return { session: null };
}

/* ---------------- Login (PAR) ---------------- */

interface Deadline {
  signal: AbortSignal;
  /** Rejects when it's over. Lookups are raced against this, not stopped,
   * because someone else may be waiting for the same answer. */
  late: Promise<never>;
}

/** One limit for the whole start, however many servers it has to ask. */
function startDeadline(): Deadline {
  const signal = AbortSignal.timeout(START_DEADLINE_MS);
  const late = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  });
  late.catch(() => {});
  return { signal, late };
}

/** Tell the host who's coming, then keep what we need for when they're back. */
async function sendToHost(
  flow: FlowState,
  browserBinding: string,
  { signal, late }: Deadline,
): Promise<{ redirectUrl: string; state: string; browserBinding: string }> {
  const requestUri = await Promise.race([pushParRequest(flow, signal), late])
    .catch((error) => {
      throw atHost(error, flow.pdsUrl);
    });
  await saveFlowState(flow);
  const authUrl = new URL(flow.asMeta.authorization_endpoint);
  authUrl.searchParams.set("client_id", flow.oauthClientId!);
  authUrl.searchParams.set("request_uri", requestUri);
  return { redirectUrl: authUrl.toString(), state: flow.state, browserBinding };
}

export async function startLogin(
  handleOrDid: string,
  returnTo?: string | null,
  intent?: SignInIntent | null,
  options: OAuthClientOptions | null = null,
): Promise<{ redirectUrl: string; state: string; browserBinding: string }> {
  ensureConfigured(options);
  const capabilities = options?.capabilities
    ? [...options.capabilities]
    : undefined;
  if (
    !hasValidLoginSelectionContinuationBinding(
      returnTo ?? null,
      options?.continuation,
      intent ?? null,
      options?.action ?? null,
      capabilities ?? ["identity"],
    )
  ) throw new Error("invalid OAuth continuation binding");
  const deadline = startDeadline();
  const { late } = deadline;
  const id = await Promise.race([lookUpIdentity(handleOrDid), late]);
  const persistSession = shouldPersistOAuthSession(
    options?.persistSession,
    options?.continuation,
  );
  // Identity-only flows must remain a true `atproto` login even when this DID
  // already has broader grants. The callback's downgrade protection retains
  // that stored broader session without re-requesting its permissions.
  const existingPolicy = persistentExistingSessionPolicy(
    capabilities,
    persistSession,
    options?.preserveExistingScopes,
  );
  const existingGrant = existingPolicy.validateForReplacement
    ? await Promise.race([existingGrantForScopeUpgrade(id.did), late])
    : null;
  const existing = existingPolicy.unionValidScope
    ? existingGrant?.session ?? null
    : null;
  const requiredScope = capabilities
    ? scopeForCapabilities(capabilities)
    : undefined;
  const requestedScope = options?.scope ?? (capabilities
    ? scopeForCapabilities(
      capabilities,
      existing ? grantedScopeForSession(existing) : null,
    )
    : DEFAULT_OAUTH_SCOPE);
  assertCurrentOAuthScope(requestedScope);
  const config = oauthClientConfig({ ...options, scope: requestedScope });
  const asMeta = await Promise.race([lookUpHost(id.pdsUrl), late]).catch(
    (error) => {
      throw atHost(error, id.pdsUrl);
    },
  );
  const clientId = oauthClientId(config);

  const dpop = await generateEs256KeyPair();
  const state = randomB64u(24);
  const browserBinding = randomB64u(32);
  const pkceVerifier = randomB64u(48);

  const flow: FlowState = {
    state,
    browserBindingHash: await sha256B64u(browserBinding),
    pkceVerifier,
    dpopPrivateJwk: dpop.privateJwk,
    dpopPublicJwk: dpop.publicJwk,
    oauthClientId: clientId,
    clientKid: OAUTH_KID,
    redirectUri: config.redirectUri,
    scope: config.scope,
    requiredScope,
    capabilities,
    replaceableSessionHash: existingGrant?.replaceableSessionHash,
    persistSession,
    asMeta,
    did: id.did,
    handle: id.handle,
    pdsUrl: id.pdsUrl,
    continuation: options?.continuation,
    chooseAnotherAccount: options?.chooseAnotherAccount,
    returnTo: returnTo ?? undefined,
    intent: intent ?? undefined,
    action: options?.action,
    targetName: options?.targetName,
  };
  return await sendToHost(flow, browserBinding, deadline);
}

export class OAuthAccountCreationUnsupportedError extends Error {
  constructor(host: string) {
    super(`${host} does not advertise OAuth account creation`);
    this.name = "OAuthAccountCreationUnsupportedError";
  }
}

async function discoverSignup(serviceEndpoint: string, deadline: Deadline) {
  const pdsUrl = normalizeServiceEndpoint(serviceEndpoint);
  const asMeta = await Promise.race([
    discoverAccountCreationAuthServer(pdsUrl, { signal: deadline.signal }),
    deadline.late,
  ]).catch((error) => {
    throw atHost(error, pdsUrl);
  });
  if (!asMeta.prompt_values_supported?.includes("create")) {
    throw new OAuthAccountCreationUnsupportedError(new URL(pdsUrl).hostname);
  }
  return { pdsUrl, asMeta };
}

/** Where an app can send someone to sign up, once the host has said it's up and
 * takes them. The app starts OAuth there itself. */
export async function hostSignupAddress(
  serviceEndpoint: string,
): Promise<string> {
  return (await discoverSignup(serviceEndpoint, startDeadline())).pdsUrl;
}

/**
 * Start OAuth from a host rather than an existing handle. Hosts that advertise
 * the optional OAuth `prompt=create` capability can create the account inside
 * their authorization interface and finish the same redirect flow.
 */
export async function startHostAccountCreation(
  serviceEndpoint: string,
  returnTo?: string | null,
  intent?: SignInIntent | null,
  options: OAuthClientOptions | null = null,
  continuation?: "login_selection" | null,
): Promise<{ redirectUrl: string; state: string; browserBinding: string }> {
  ensureConfigured(options);
  const capabilities = options?.capabilities
    ? [...options.capabilities]
    : undefined;
  if (
    !hasValidLoginSelectionContinuationBinding(
      returnTo ?? null,
      continuation,
      intent ?? null,
      options?.action ?? null,
      capabilities ?? ["identity"],
    )
  ) throw new Error("invalid OAuth continuation binding");
  const requiredScope = capabilities
    ? scopeForCapabilities(capabilities)
    : undefined;
  const requestedScope = options?.scope ?? requiredScope ??
    DEFAULT_OAUTH_SCOPE;
  assertCurrentOAuthScope(requestedScope);
  const config = oauthClientConfig({ ...options, scope: requestedScope });
  const deadline = startDeadline();
  const { pdsUrl, asMeta } = await discoverSignup(serviceEndpoint, deadline);
  const clientId = oauthClientId(config);
  const dpop = await generateEs256KeyPair();
  const state = randomB64u(24);
  const browserBinding = randomB64u(32);
  const pkceVerifier = randomB64u(48);
  const flow: FlowState = {
    state,
    browserBindingHash: await sha256B64u(browserBinding),
    pkceVerifier,
    dpopPrivateJwk: dpop.privateJwk,
    dpopPublicJwk: dpop.publicJwk,
    oauthClientId: clientId,
    clientKid: OAUTH_KID,
    redirectUri: config.redirectUri,
    scope: config.scope,
    requiredScope,
    capabilities,
    persistSession: shouldPersistOAuthSession(
      options?.persistSession,
      continuation ?? undefined,
    ),
    asMeta,
    pdsUrl,
    prompt: "create",
    continuation: continuation ?? undefined,
    returnTo: returnTo ?? undefined,
    intent: intent ?? undefined,
    action: options?.action,
    targetName: options?.targetName,
  };
  return await sendToHost(flow, browserBinding, deadline);
}

async function pushParRequest(
  flow: FlowState,
  signal: AbortSignal,
  attempt = 0,
): Promise<string> {
  if (attempt === 0) flow.asNonce = lastNonces.get(flow.asMeta.issuer);
  const { res, newNonce } = await postAsClient(
    flow,
    flow.asMeta.pushed_authorization_request_endpoint,
    {
      response_type: "code",
      redirect_uri: flow.redirectUri ?? defaultRedirectUri(),
      scope: flow.scope ?? DEFAULT_OAUTH_SCOPE,
      state: flow.state,
      code_challenge: await sha256B64u(flow.pkceVerifier),
      code_challenge_method: "S256",
      ...(flow.handle && { login_hint: flow.handle }),
      ...(flow.prompt && { prompt: flow.prompt }),
    },
    signal,
  );

  if (res.status === 400 || res.status === 401) {
    const errBody = await readOAuthServerJson(res).catch(() => ({})) as {
      error?: string;
    };
    if (errBody.error === "use_dpop_nonce" && attempt === 0 && newNonce) {
      return await pushParRequest(flow, signal, 1);
    }
    throw new Error(`PAR error: ${oauthServerErrorCode(errBody.error)}`);
  }
  if (!res.ok) {
    throw new Error(`PAR failed: HTTP ${res.status}`);
  }

  requireDpopNonce(newNonce, "PAR");
  const json = await readOAuthServerJson(res) as Record<string, unknown>;
  if (
    typeof json.request_uri !== "string" || !json.request_uri ||
    json.request_uri.length > 2_048 ||
    typeof json.expires_in !== "number" ||
    !Number.isFinite(json.expires_in) || json.expires_in <= 0
  ) throw new Error("PAR response was invalid");
  return json.request_uri;
}

/* ---------------- Callback / token exchange ---------------- */

export interface CallbackResult {
  did: string;
  handle: string;
  pdsUrl: string;
  returnTo?: string;
  intent?: SignInIntent;
  continuation?: "login_selection";
  chooseAnotherAccount?: boolean;
  mode?: "create";
  capabilities?: OAuthCapability[];
  grantedScope: string;
  authorizationSufficient: boolean;
  scopeConflict: boolean;
  action?: OAuthAction;
  targetName?: string;
}

export interface CancelledOAuthFlow {
  returnTo?: string;
  intent?: SignInIntent;
  prompt?: "create";
  continuation?: "login_selection";
  chooseAnotherAccount?: boolean;
  mode?: "create";
  capabilities?: OAuthCapability[];
  action?: OAuthAction;
  targetName?: string;
  handle?: string;
}

export interface OAuthCallbackClientBinding {
  clientId: string;
  redirectUri: string;
}

function flowMatchesCallbackClient(
  flow: Pick<FlowState, "oauthClientId" | "redirectUri" | "scope">,
  expected: OAuthCallbackClientBinding,
): boolean {
  const flowClientId = flow.oauthClientId ?? oauthClientId(oauthClientConfig({
    scope: flow.scope,
  }));
  const flowRedirectUri = flow.redirectUri ?? defaultRedirectUri();
  // Running locally, the client_id also spells out the scope that was asked
  // for, so the expected one has to be built the same way to compare.
  const expectedClientId = oauthClientId(
    oauthClientConfig({ ...expected, scope: flow.scope }),
  );
  return flowClientId === expectedClientId &&
    flowRedirectUri === expected.redirectUri;
}

export function flowMatchesCallbackClientForTest(
  flow: { oauthClientId?: string; redirectUri?: string; scope?: string },
  expected: OAuthCallbackClientBinding,
): boolean {
  return flowMatchesCallbackClient(flow, expected);
}

export function oauthRecoveryModeForPrompt(
  prompt: "create" | "login" | undefined,
): "create" | undefined {
  return prompt === "create" ? "create" : undefined;
}

async function flowMatchesBrowserBinding(
  flow: Pick<FlowState, "browserBindingHash">,
  browserBinding?: string,
): Promise<boolean> {
  return typeof browserBinding === "string" && browserBinding.length > 0 &&
    await sha256B64u(browserBinding) === flow.browserBindingHash;
}

export async function flowMatchesBrowserBindingForTest(
  browserBindingHash: string,
  browserBinding?: string,
): Promise<boolean> {
  return await flowMatchesBrowserBinding(
    { browserBindingHash },
    browserBinding,
  );
}

/** The same way back was opened twice, and the first visit has the login. */
export class LoginAlreadyUsedError extends Error {
  constructor(readonly returnTo: string | undefined) {
    super("login already used");
    this.name = "LoginAlreadyUsedError";
  }
}

/** Consume a denied or failed authorization flow while retaining only the safe
 * context needed to restore the action that initiated it. */
export async function cancelOAuthFlow(
  state: string,
  expectedClient: OAuthCallbackClientBinding,
  browserBinding: string,
): Promise<CancelledOAuthFlow | null> {
  const saved = await loadFlowState(state);
  if (!saved) return null;
  const { flow } = saved;
  if (!flowMatchesCallbackClient(flow, expectedClient)) {
    return null;
  }
  if (!await flowMatchesBrowserBinding(flow, browserBinding)) return null;
  if (!flow.used) await claimFlowState(saved);
  return {
    returnTo: flow.returnTo,
    intent: flow.intent,
    prompt: flow.prompt,
    continuation: flow.continuation,
    chooseAnotherAccount: flow.chooseAnotherAccount,
    mode: oauthRecoveryModeForPrompt(flow.prompt),
    capabilities: flow.capabilities,
    action: flow.action,
    targetName: flow.targetName,
    handle: flow.handle,
  };
}

export async function completeCallback(
  params: { state: string; code: string; iss: string },
  expectedClient: OAuthCallbackClientBinding,
  browserBinding: string,
): Promise<CallbackResult> {
  const saved = await loadFlowState(params.state);
  if (!saved) throw new Error("invalid or expired state");
  const { flow } = saved;
  if (!flowMatchesCallbackClient(flow, expectedClient)) {
    throw new Error("OAuth callback client mismatch");
  }
  if (!await flowMatchesBrowserBinding(flow, browserBinding)) {
    throw new Error("OAuth callback browser mismatch");
  }
  if (flow.used) throw new LoginAlreadyUsedError(flow.returnTo);
  if (
    !hasValidLoginSelectionContinuationBinding(
      flow.returnTo ?? null,
      flow.continuation,
      flow.intent ?? null,
      flow.action ?? null,
      flow.capabilities ?? ["identity"],
    )
  ) throw new Error("invalid OAuth continuation binding");
  ensureConfigured({
    clientId: flow.oauthClientId,
    redirectUri: flow.redirectUri,
    scope: flow.scope,
  });
  let callbackIssuer: string;
  try {
    callbackIssuer = normalizeServiceEndpoint(params.iss);
  } catch {
    throw new Error("invalid callback issuer");
  }
  if (flow.asMeta.issuer !== callbackIssuer) {
    throw new Error(
      `issuer mismatch: ${callbackIssuer} vs ${flow.asMeta.issuer}`,
    );
  }

  // Before the claim, so if our own lookup fails they can try again.
  await assertPublicHost(flow.asMeta.token_endpoint).catch((error) => {
    throw atHost(error, flow.pdsUrl);
  });
  // A host may cancel the whole login if it sees the same code twice.
  if (!await claimFlowState(saved)) {
    throw new LoginAlreadyUsedError(flow.returnTo);
  }
  const tokenRes = await tokenRequest(flow, {
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: flow.redirectUri ?? defaultRedirectUri(),
    code_verifier: flow.pkceVerifier,
  }).catch((error) => {
    throw atHost(error, flow.pdsUrl);
  });
  // Often we only wanted to know who they are. Whatever we don't keep goes
  // straight back, so the host never lists us for it.
  const giveBack = () => {
    if (!tokenRes.refresh_token) return;
    void giveBackLogin({
      pdsUrl: flow.pdsUrl,
      asIssuer: flow.asMeta.issuer,
      oauthClientId: flow.oauthClientId,
      clientKid: flow.clientKid,
      refreshToken: tokenRes.refresh_token,
      dpopPrivateJwk: flow.dpopPrivateJwk,
      dpopPublicJwk: flow.dpopPublicJwk,
      asNonce: flow.asNonce,
      scope: tokenRes.scope,
    });
  };
  const { kept, result } = await acceptLogin(flow, tokenRes).catch((error) => {
    giveBack();
    throw error;
  });
  if (!kept) giveBack();
  return result;
}

/** Check that the host's answer is what we asked for, and keep it if we need
 * it. */
async function acceptLogin(
  flow: FlowState,
  tokenRes: TokenResponse,
): Promise<{ kept: boolean; result: CallbackResult }> {
  const requestedScope = flow.scope ?? DEFAULT_OAUTH_SCOPE;
  if (!scopeSafelyCoversScope(requestedScope, tokenRes.scope)) {
    throw new Error("token response scope exceeds requested authorization");
  }

  if (flow.did && tokenRes.sub !== flow.did) {
    throw new Error(
      `sub mismatch: token sub=${tokenRes.sub} flow did=${flow.did}`,
    );
  }

  let did = flow.did;
  let handle = flow.handle;
  let pdsUrl = flow.pdsUrl;
  if (!did || !handle) {
    const identity = await resolveIdentity(tokenRes.sub);
    const identityAuthServer = await discoverAuthServer(identity.pdsUrl);
    if (identityAuthServer.issuer !== flow.asMeta.issuer) {
      throw new Error(
        "created account is not authoritative for the selected host",
      );
    }
    did = identity.did;
    handle = identity.handle;
    pdsUrl = identity.pdsUrl;
  }

  const authorizationSufficient = !flow.requiredScope ||
    scopeCoversScope(tokenRes.scope, flow.requiredScope);
  let scopeConflict = false;
  let kept = false;
  if (flow.persistSession !== false && authorizationSufficient) {
    if (!tokenRes.refresh_token) {
      throw new Error("token response missing refresh_token");
    }
    const session: SessionData = {
      did,
      handle,
      pdsUrl,
      asIssuer: flow.asMeta.issuer,
      oauthClientId: flow.oauthClientId ?? oauthClientId(oauthClientConfig()),
      clientKid: flow.clientKid,
      accessToken: tokenRes.access_token,
      refreshToken: tokenRes.refresh_token,
      expiresAt: Date.now() + tokenRes.expires_in * 1000,
      dpopPrivateJwk: flow.dpopPrivateJwk,
      dpopPublicJwk: flow.dpopPublicJwk,
      asNonce: flow.asNonce,
      identityCheckedAt: Date.now(),
      scope: tokenRes.scope,
    };
    const saved = await saveCallbackSession(
      session,
      flow.replaceableSessionHash,
      flow.capabilities,
    );
    // Two capability upgrades may have started from the same older grant.
    // Neither token can be merged with the other, so preserve the winner and
    // have the callback restart authorization for the fresh union.
    scopeConflict = saved === "conflict";
    kept = saved === "saved";
    // A narrower identity-only callback never replaces a more capable stored
    // session. The current tokens remain valid for this account.
  }
  const result: CallbackResult = {
    did,
    handle,
    pdsUrl,
    returnTo: flow.returnTo,
    intent: flow.intent,
    continuation: flow.continuation,
    chooseAnotherAccount: flow.chooseAnotherAccount,
    mode: oauthRecoveryModeForPrompt(flow.prompt),
    capabilities: flow.capabilities,
    grantedScope: tokenRes.scope,
    authorizationSufficient,
    scopeConflict,
    action: flow.action,
    targetName: flow.targetName,
  };
  return { kept, result };
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
  scope: string;
  sub: string;
}

function parseTokenResponse(
  value: unknown,
  options: { requireRefreshToken: boolean },
): TokenResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("token response was not a JSON object");
  }
  const record = value as Record<string, unknown>;
  const accessToken = record.access_token;
  const refreshToken = record.refresh_token;
  const tokenType = record.token_type;
  const expiresIn = record.expires_in;
  const scope = typeof record.scope === "string" ? record.scope.trim() : null;
  const sub = record.sub;

  if (typeof accessToken !== "string" || !accessToken) {
    throw new Error("token response missing access_token");
  }
  if (
    options.requireRefreshToken &&
    (typeof refreshToken !== "string" || !refreshToken)
  ) {
    throw new Error("token response missing refresh_token");
  }
  if (
    refreshToken !== undefined &&
    (typeof refreshToken !== "string" || !refreshToken)
  ) {
    throw new Error("token response has invalid refresh_token");
  }
  if (typeof tokenType !== "string" || tokenType.toLowerCase() !== "dpop") {
    throw new Error("token response token_type must be DPoP");
  }
  if (
    typeof expiresIn !== "number" || !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  ) {
    throw new Error("token response missing expires_in");
  }
  if (typeof sub !== "string" || !sub.startsWith("did:")) {
    throw new Error("token response missing account DID");
  }
  if (!scope) {
    throw new Error("token response missing scope");
  }
  if (!scopeTokens(scope).includes("atproto")) {
    throw new Error("token response scope must include atproto");
  }
  if (
    record.scopes !== undefined &&
    (typeof record.scopes !== "string" ||
      !sameScopeTokenSet(scope, record.scopes))
  ) {
    throw new Error("token response has inconsistent scope fields");
  }

  return {
    access_token: accessToken,
    refresh_token: typeof refreshToken === "string" ? refreshToken : undefined,
    token_type: tokenType,
    expires_in: expiresIn,
    scope,
    sub,
  };
}

export function tokenResponseScopeForTest(
  value: unknown,
  requireRefreshToken = true,
): string {
  return parseTokenResponse(value, { requireRefreshToken }).scope;
}

function sameScopeTokenSet(left: string, right: string): boolean {
  const leftTokens = scopeTokens(left);
  const rightTokens = new Set(scopeTokens(right));
  return leftTokens.length === rightTokens.size &&
    leftTokens.every((token) => rightTokens.has(token));
}

async function tokenRequest(
  flow: {
    asMeta: AuthServerMetadata;
    dpopPrivateJwk: JsonWebKey;
    dpopPublicJwk: JsonWebKey;
    oauthClientId?: string;
    clientKid?: string;
    asNonce?: string;
  },
  bodyParams: Record<string, string>,
  attempt = 0,
): Promise<TokenResponse> {
  if (attempt === 0) {
    flow.asNonce = lastNonces.get(flow.asMeta.issuer) ?? flow.asNonce;
  }
  const { res, newNonce } = await postAsClient(
    flow,
    flow.asMeta.token_endpoint,
    bodyParams,
  );

  if (res.status === 400 || res.status === 401) {
    const errBody = await readOAuthServerJson(res).catch(() => ({})) as {
      error?: string;
    };
    if (errBody.error === "use_dpop_nonce" && attempt === 0 && newNonce) {
      return tokenRequest(flow, bodyParams, 1);
    }
    throw new Error(`token error: ${oauthServerErrorCode(errBody.error)}`);
  }
  if (!res.ok) {
    throw new Error(`token request failed: HTTP ${res.status}`);
  }

  requireDpopNonce(newNonce, "token");
  const tokenBody = await readOAuthServerJson(res).catch(() => null);
  return parseTokenResponse(tokenBody, {
    requireRefreshToken: bodyParams.grant_type === "authorization_code",
  });
}

/** Each host's latest nonce. Without it, a host turns the first request away
 * just to hand us one. */
const lastNonces = new Map<string, string>();

function rememberNonce(issuer: string, nonce: string): void {
  lastNonces.delete(issuer);
  if (nonce.length > 512) return;
  lastNonces.set(issuer, nonce);
  if (lastNonces.size > MOST_NONCES) {
    lastNonces.delete(lastNonces.keys().next().value!);
  }
}

/** Post to a host as this app, with the key the login belongs to. */
async function postAsClient(
  flow: Parameters<typeof tokenRequest>[0],
  endpoint: string,
  bodyParams: Record<string, string>,
  signal = AbortSignal.timeout(ATPROTO_FETCH_TIMEOUT_MS),
): Promise<{ res: Response; newNonce: string | null }> {
  const clientId = flow.oauthClientId ?? oauthClientId(oauthClientConfig());
  const body = new URLSearchParams({
    ...bodyParams,
    client_id: clientId,
  });
  if (!isPublicLocalhostOAuthClientId(clientId)) {
    body.set(
      "client_assertion_type",
      "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    );
    body.set(
      "client_assertion",
      await buildClientAssertion(flow.asMeta.issuer, clientId, flow.clientKid),
    );
  }

  const dpopProof = await buildDpopProof({
    privateJwk: flow.dpopPrivateJwk,
    publicJwk: flow.dpopPublicJwk,
    htm: "POST",
    htu: endpoint,
    nonce: flow.asNonce,
  });

  const res = await hostFetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      dpop: dpopProof,
    },
    body,
    redirect: "manual",
    signal,
  });

  const newNonce = res.headers.get("dpop-nonce");
  if (newNonce) {
    flow.asNonce = newNonce;
    rememberNonce(flow.asMeta.issuer, newNonce);
  }
  return { res, newNonce };
}

/* ---------------- Giving a login back ---------------- */

/** What a host needs to know which login we mean, and that it was ours. */
export type HostLogin = Pick<
  SessionData,
  | "pdsUrl"
  | "asIssuer"
  | "refreshToken"
  | "dpopPrivateJwk"
  | "dpopPublicJwk"
  | "oauthClientId"
  | "clientKid"
  | "asNonce"
  | "scope"
>;

/** A host that's briefly down gets another two chances. */
const GIVE_BACK_AFTER_MS = [0, 5_000, 60_000];

/**
 * Tell a host we no longer need a login, so it stops listing us as connected.
 * Our own copy is already gone by now, and nobody should wait for a slow host
 * to log out, so callers don't wait for this. It never fails.
 */
export async function giveBackLogin(
  login: HostLogin,
  afterMs: readonly number[] = GIVE_BACK_AFTER_MS,
): Promise<boolean> {
  let problem: unknown;
  for (const delay of afterMs) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      await revokeAtHost(login);
      return true;
    } catch (error) {
      problem = error;
    }
  }
  logOAuthFailure("revoke", atHost(problem, login.pdsUrl));
  return false;
}

/** The same, for a row that has just left the database. */
export async function giveBackStoredLogin(
  did: string,
  serialized: string,
): Promise<void> {
  const login = await openFromStorage<SessionData>(
    `oauth_session:${did}`,
    serialized,
  ).catch(() => null);
  if (login?.refreshToken) await giveBackLogin(login);
}

async function revokeAtHost(login: HostLogin): Promise<void> {
  const asMeta = await lookUpHost(login.pdsUrl);
  if (asMeta.issuer !== login.asIssuer) {
    throw new Error("authorization server issuer changed for session");
  }
  if (!asMeta.revocation_endpoint) return;
  const flow = {
    asMeta,
    dpopPrivateJwk: login.dpopPrivateJwk,
    dpopPublicJwk: login.dpopPublicJwk,
    oauthClientId: oauthClientIdForSession(login),
    clientKid: login.clientKid,
    asNonce: login.asNonce,
  };
  // The nonce we kept is often old by now. The refusal comes with a new one.
  for (let attempt = 0;; attempt++) {
    const { res, newNonce } = await postAsClient(
      flow,
      asMeta.revocation_endpoint,
      { token: login.refreshToken },
    );
    if (res.ok) {
      await res.body?.cancel().catch(() => {});
      return;
    }
    if (res.status !== 400 && res.status !== 401) {
      await res.body?.cancel().catch(() => {});
      throw new Error(`revoke failed: HTTP ${res.status}`);
    }
    const { error } = await readOAuthServerJson(res).catch(() => ({})) as {
      error?: string;
    };
    if (error !== "use_dpop_nonce" || attempt > 0 || !newNonce) {
      throw new Error(`revoke error: ${oauthServerErrorCode(error)}`);
    }
  }
}

/* ---------------- Refresh + valid-session retrieval ---------------- */

async function refreshSession(session: SessionData): Promise<SessionData> {
  const asMeta = await discoverAuthServer(session.pdsUrl);
  if (asMeta.issuer !== session.asIssuer) {
    await deleteSessionIfUnchanged(session);
    throw new Error("authorization server issuer changed for session");
  }
  const tokenFlow = {
    asMeta,
    dpopPrivateJwk: session.dpopPrivateJwk,
    dpopPublicJwk: session.dpopPublicJwk,
    oauthClientId: oauthClientIdForSession(session),
    clientKid: session.clientKid,
    asNonce: session.asNonce,
  };
  const tokenRes = await tokenRequest(
    tokenFlow,
    { grant_type: "refresh_token", refresh_token: session.refreshToken },
  ).catch(async (error) => {
    if (error.message === "token error: invalid_grant") {
      await endRefusedLogin(session);
    }
    throw error;
  });
  if (tokenRes.sub !== session.did) {
    await deleteSessionIfUnchanged(session);
    throw new Error(
      `sub mismatch on refresh: token sub=${tokenRes.sub} session did=${session.did}`,
    );
  }
  if (
    !scopeSafelyCoversScope(grantedScopeForSession(session), tokenRes.scope)
  ) {
    throw new Error("refreshed token scope exceeds existing authorization");
  }
  const updated: SessionData = {
    ...session,
    accessToken: tokenRes.access_token,
    refreshToken: tokenRes.refresh_token ?? session.refreshToken,
    expiresAt: Date.now() + tokenRes.expires_in * 1000,
    asNonce: tokenFlow.asNonce,
    scope: tokenRes.scope,
    oauthClientId: tokenFlow.oauthClientId,
  };
  return await saveRefreshedSession(session, updated);
}

/** The host says this login is over, so it's over here too, on every device.
 * If the row has changed, someone has just renewed it or logged in again, and
 * nothing happens. */
async function endRefusedLogin(session: SessionData): Promise<void> {
  const unchanged = [session.did, storedAs.get(session) ?? ""];
  await withDb((c) =>
    c.execute({
      sql: `DELETE FROM app_session WHERE did IN (
        SELECT did FROM oauth_session WHERE did = ? AND value = ?
      )`,
      args: unchanged,
    })
  );
  await deleteSessionIfUnchanged(session);
}

async function refreshSessionIdentity(
  session: SessionData,
): Promise<SessionData | null> {
  if (
    session.identityCheckedAt &&
    Date.now() - session.identityCheckedAt < IDENTITY_RECHECK_INTERVAL_MS
  ) {
    return session;
  }
  try {
    const identity = await resolveIdentity(session.did);
    let asIssuer = session.asIssuer;
    if (identity.pdsUrl !== session.pdsUrl) {
      const asMeta = await discoverAuthServer(identity.pdsUrl);
      if (asMeta.issuer !== session.asIssuer) {
        await deleteSessionIfUnchanged(session);
        return null;
      }
      asIssuer = asMeta.issuer;
    }
    const updated: SessionData = {
      ...session,
      handle: identity.handle,
      pdsUrl: identity.pdsUrl,
      asIssuer,
      identityCheckedAt: Date.now(),
    };
    if (await replaceSessionIfUnchanged(updated, storedAs.get(session))) {
      return updated;
    }
    return (await loadSession(session.did)) ?? null;
  } catch {
    // Discovery errors can retain authorization details in their cause chain.
    if (IS_DEV) console.warn("session identity refresh failed");
    return session;
  }
}

/** Long enough for a slow host. If a server stops halfway, another one may
 * take over after this. */
const RENEWAL_LEASE_MS = 45_000;
const RENEWAL_WAIT_MS = 15_000;
const renewals = new Map<string, Promise<SessionData | null>>();

/**
 * A host gives out one renewal key at a time, and ends the login if an old one
 * comes back. So each account renews once: everyone else here waits for that
 * answer, and the other servers wait on a lease in the database.
 */
export function renewSessionOnce(
  stale: SessionData,
  renew: (session: SessionData) => Promise<SessionData> = refreshSession,
): Promise<SessionData | null> {
  const running = renewals.get(stale.did);
  if (running) return running;
  const renewal = renewUnderLease(stale, renew).finally(() =>
    renewals.delete(stale.did)
  );
  renewals.set(stale.did, renewal);
  return renewal;
}

async function renewUnderLease(
  stale: SessionData,
  renew: (session: SessionData) => Promise<SessionData>,
): Promise<SessionData | null> {
  const lease = `oauth-refresh:${stale.did}`;
  const owner = randomB64u(12);
  const giveUpAt = Date.now() + RENEWAL_WAIT_MS;
  while (true) {
    if (await tryAcquireWorkerLease(lease, owner, RENEWAL_LEASE_MS)) {
      try {
        // Someone may have finished just before this got the lease.
        const latest = await loadSession(stale.did);
        return !latest || !isDueForRenewal(latest)
          ? latest
          : await renew(latest);
      } finally {
        await releaseWorkerLease(lease, owner).catch(() => {});
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
    const latest = await loadSession(stale.did);
    if (!latest || !isDueForRenewal(latest)) return latest;
    if (Date.now() > giveUpAt) throw new Error("renewal is taking too long");
  }
}

function isDueForRenewal(session: SessionData): boolean {
  return session.expiresAt - ACCESS_TOKEN_REFRESH_THRESHOLD_MS <= Date.now();
}

export async function getValidSession(
  did: string,
  options: { quiet?: boolean } = {},
): Promise<SessionData | null> {
  let session = await loadSession(did);
  if (!session) return null;
  session = await refreshSessionIdentity(session);
  if (!session) return null;
  if (!isDueForRenewal(session)) return session;
  try {
    const renewed = await renewSessionOnce(session);
    return renewed && await refreshSessionIdentity(renewed);
  } catch (error) {
    if (!options.quiet) logOAuthFailure("renew", atHost(error, session.pdsUrl));
    // Renewal starts a minute early, so a host that's briefly down doesn't
    // have to end anything.
    const latest = await loadSession(did).catch(() => null);
    return latest && latest.expiresAt > Date.now() ? latest : null;
  }
}

export async function getSessionForCapabilities(
  did: string,
  capabilities: readonly OAuthCapability[],
  options: { quiet?: boolean } = {},
): Promise<SessionData | null> {
  const session = await getValidSession(did, options);
  if (!session) return null;
  return hasOAuthCapabilities(
      grantedScopeForSession(session),
      capabilities,
    )
    ? session
    : null;
}

/* ---------------- Authed PDS request ---------------- */

export interface AuthedFetchInit extends Omit<RequestInit, "headers"> {
  headers?: Record<string, string>;
}

export async function authedFetch(
  did: string,
  url: string,
  init: AuthedFetchInit = {},
  attempt = 0,
): Promise<Response> {
  const session = await getValidSession(did);
  if (!session) throw new Error(`no session for ${did}`);
  if (!isAuthedPdsTargetForSession(session.pdsUrl, url)) {
    throw new Error("authenticated request target does not match session PDS");
  }

  const method = (init.method ?? "GET").toUpperCase();
  const dpop = await buildDpopProof({
    privateJwk: session.dpopPrivateJwk,
    publicJwk: session.dpopPublicJwk,
    htm: method,
    htu: url,
    nonce: session.pdsNonce,
    accessToken: session.accessToken,
  });

  const res = await hostFetch(url, {
    ...init,
    method,
    redirect: "manual",
    signal: init.signal ?? AbortSignal.timeout(ATPROTO_FETCH_TIMEOUT_MS),
    headers: {
      ...(init.headers ?? {}),
      authorization: `DPoP ${session.accessToken}`,
      dpop,
    },
  });

  const newNonce = res.headers.get("dpop-nonce");
  requireDpopNonce(newNonce, "PDS");
  if (newNonce && newNonce !== session.pdsNonce) {
    const updated = { ...session, pdsNonce: newNonce };
    await replaceSessionIfUnchanged(updated, storedAs.get(session));
    if (res.status === 401 && attempt === 0) {
      return await authedFetch(did, url, init, 1);
    }
  }

  return res;
}

function isAuthedPdsTargetForSession(pdsUrl: string, target: string): boolean {
  try {
    const pds = new URL(normalizeServiceEndpoint(pdsUrl));
    const url = new URL(target);
    return !url.username && !url.password && url.origin === pds.origin;
  } catch {
    return false;
  }
}

export function isAuthedPdsTargetForSessionForTest(
  pdsUrl: string,
  target: string,
): boolean {
  return isAuthedPdsTargetForSession(pdsUrl, target);
}

function requireDpopNonce(
  nonce: string | null,
  source: "PAR" | "token" | "PDS",
): asserts nonce is string {
  if (!nonce) throw new Error(`${source} response missing DPoP nonce`);
}

function oauthServerErrorCode(value: unknown): string {
  return typeof value === "string" && /^[A-Za-z0-9_.:-]{1,64}$/.test(value)
    ? value
    : "unknown_error";
}

async function readOAuthServerJson(response: Response): Promise<unknown> {
  const contentType = (response.headers.get("content-type") ?? "")
    .toLowerCase();
  if (!contentType.includes("application/json")) {
    await response.body?.cancel().catch(() => {});
    throw new Error("OAuth server returned a non-JSON response");
  }
  const body = await readResponseTextWithLimit(
    response,
    MAX_OAUTH_SERVER_RESPONSE_BYTES,
  );
  if (!body.ok) throw new Error(`OAuth server ${body.error}`);
  try {
    return JSON.parse(body.text);
  } catch {
    throw new Error("OAuth server returned invalid JSON");
  }
}

export async function readOAuthServerJsonForTest(
  response: Response,
): Promise<unknown> {
  return await readOAuthServerJson(response);
}
