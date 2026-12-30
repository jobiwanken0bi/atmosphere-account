/**
 * Login with Atmosphere 1.1.0, for the server of an app that offers it.
 *
 * Runs anywhere with web-standard `fetch` and `crypto`: Node 20 or later, Deno,
 * Bun and edge runtimes. It has no dependencies, so save a copy in your project.
 *
 *   const login = createAtmosphereLogin({ clientId, returnUri });
 *   const { url, cookie } = login.start();        // send the person to `url`
 *   const result = await login.finish(request);   // when they come back
 *
 * With `signup: true`, a result can also be the host they chose for a new
 * account. Start your OAuth there with `prompt=create`.
 *
 * A result only says which account the person chose. It isn't proof that the
 * account is theirs: always finish with your own AT Protocol OAuth.
 */
const ATMOSPHERE_ORIGIN = "https://login.atmosphereaccount.com";
const STATE_COOKIE = "atmosphere_login_";
// Long enough to make an account on the way.
const STATE_COOKIE_MAX_AGE_SEC = 60 * 60;
const MAX_REMEMBERED_TOKENS = 10_000;
const DEFAULT_MAX_TOKEN_AGE_SEC = 5 * 60;
const DEFAULT_JWKS_TIMEOUT_MS = 3000;
const DEFAULT_JWKS_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_JWKS_MAX_BYTES = 64 * 1024;
const MAX_SELECTION_TOKEN_BYTES = 8 * 1024;
const CLOCK_ALLOWANCE_SEC = 30;
// Neither made-up tokens nor an outage can make us ask for the keys over and
// over.
const MIN_JWKS_REFRESH_MS = 30 * 1000;
// The keys rarely change, so old ones beat no login at all, for a while.
const MAX_JWKS_AGE_MS = 24 * 60 * 60 * 1000;
const JWKS_RETRY_MS = 200;
const jwksCache = new Map();

/**
 * @typedef {object} AtmosphereLoginOptions
 * @property {string} clientId Your registered client ID.
 * @property {string} returnUri The registered address `finish` runs at.
 * @property {string} [scope] Shown to the picker. Your own OAuth sets the scopes.
 * @property {string} [atmosphereOrigin] Another deployment, for testing.
 * @property {ReplayStore} [replayStore] Needed once you run more than one server.
 * @property {typeof fetch} [fetchImpl]
 *
 * @typedef {object} ReplayStore
 * @property {(id: string, expiresAtSec: number) => boolean | Promise<boolean>} consume
 * Remember `id` until it expires. Say `false` if it was already there.
 *
 * @typedef {object} ChosenAccount
 * @property {string} did Permanent. Compare it with the `sub` your OAuth returns.
 * @property {string} handle A name to show. People can change it.
 * @property {string | null} pdsUrl
 *
 * @typedef {"not_started" | "cancelled" | "expired" | "replayed"
 *   | "clock_behind" | "wrong_client" | "wrong_return_uri" | "invalid_token"
 *   | "invalid_request" | "keys_unavailable" | "store_unavailable"
 * } AtmosphereLoginErrorCode
 *
 * @typedef {{ ok: true, account: ChosenAccount, signupHost: null, claims: any,
 *       cookie: string }
 *   | { ok: false, code: AtmosphereLoginErrorCode, error: string,
 *       cancelled: boolean, cookie: string | null, cause?: unknown }
 * } AtmosphereLoginResult Act on `code`, which never changes. `cause` is the
 * error behind it, when there is one.
 *
 * @typedef {AtmosphereLoginResult
 *   | { ok: true, account: null, signupHost: `https://${string}`, claims: any,
 *       cookie: string }
 * } AtmosphereSignupResult There's no account yet when `signupHost` is set.
 */

/** Everything an app's server needs for Login with Atmosphere.
 *
 * Set `signup` once your app can start a signup itself: a new account then comes
 * back as its host, for your own OAuth to ask with `prompt=create`. Without it,
 * people make the account first and come back with it, but approve twice.
 * @template {boolean} [Signup=false]
 * @param {AtmosphereLoginOptions & { signup?: Signup }} options */
export function createAtmosphereLogin(options) {
  for (const key of ["clientId", "returnUri"]) {
    if (!options?.[key] || !isSafeAbsoluteUrl(options[key])) {
      throw new Error(`Login with Atmosphere needs a full ${key} address`);
    }
  }
  const { clientId, returnUri, scope, signup, replayStore, fetchImpl } =
    options;
  const atmosphereOrigin = new URL(
    options.atmosphereOrigin || ATMOSPHERE_ORIGIN,
  ).origin;
  // Only an https address may use the cookie name other subdomains can't set.
  const secure = new URL(returnUri).protocol === "https:";
  const cookieName = (state) =>
    `${secure ? "__Host-" : ""}${STATE_COOKIE}${state}`;
  // Lasts a while instead of being used up, so someone can go Back from their
  // host and choose another account. Each answer still counts only once.
  const stateCookie = (state) =>
    `${
      cookieName(state)
    }=1; Path=/; Max-Age=${STATE_COOKIE_MAX_AGE_SEC}; HttpOnly; SameSite=Lax${
      secure ? "; Secure" : ""
    }`;

  return {
    /** Send the person to `url`, and set `cookie` on the same response. With
     * `create`, it opens on making a new account.
     * @param {{ create?: boolean }} [how]
     * @returns {{ url: string, cookie: string, state: string }} */
    start({ create = false } = {}) {
      const state = b64uEncode(crypto.getRandomValues(new Uint8Array(24)));
      const url = new URL("/login/select", atmosphereOrigin);
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("return_uri", returnUri);
      url.searchParams.set("state", state);
      if (scope) url.searchParams.set("scope", scope);
      if (create) url.searchParams.set("prompt", "create");
      if (signup) url.searchParams.set("signup", "host");
      return {
        url: url.toString(),
        state,
        cookie: stateCookie(state),
      };
    },

    /** Check the request that came back to `returnUri`. Takes a web `Request`,
     * or a Node one (`{ url, headers }`). Set `cookie` on your response.
     * @param {{ url: string, headers: any }} request
     * @returns {Promise<Signup extends true ? AtmosphereSignupResult
     *   : AtmosphereLoginResult>} */
    async finish(request) {
      const fail = (code, error, cookie = null, cause) => ({
        ok: false,
        code,
        error,
        cancelled: code === "cancelled",
        cookie,
        cause,
      });
      let params;
      try {
        params = new URL(request.url, returnUri).searchParams;
      } catch {
        return fail("invalid_request", "invalid callback URL");
      }
      const state = params.get("state") || "";
      if (
        !/^[A-Za-z0-9_-]{32}$/.test(state) ||
        !hasCookie(request.headers, cookieName(state))
      ) return fail("not_started", "login was not started in this browser");
      const cookie = stateCookie(state);
      if (params.has("error")) {
        return params.get("error") === "access_denied"
          ? fail("cancelled", "cancelled", cookie)
          : fail("invalid_request", "login failed", cookie);
      }
      const result = await verifyAtmosphereLoginCallback({
        url: `${returnUri.split("#")[0].split("?")[0]}?${params}`,
        atmosphereOrigin,
        expectedClientId: clientId,
        expectedReturnUri: returnUri,
        expectedState: state,
        signup,
        replayStore,
        fetchImpl,
      });
      if (!result.ok) {
        return fail(result.code, result.error, cookie, result.cause);
      }
      const { claims } = result;
      const signupHost = claims.signup_host || null;
      return {
        ok: true,
        account: signupHost ? null : {
          did: claims.sub,
          handle: claims.handle,
          pdsUrl: claims.pds_url || null,
        },
        signupHost,
        claims,
        cookie,
      };
    },
  };
}

/** Remembers used logins in this process. Several servers need a shared store.
 * @returns {ReplayStore} */
export function createMemoryReplayStore() {
  const used = new Map();
  return {
    consume(id, expiresAtSec) {
      const nowSec = Date.now() / 1000;
      for (const [usedId, expires] of used) {
        // Oldest first, and they all last equally long.
        if (expires > nowSec && used.size < MAX_REMEMBERED_TOKENS) break;
        used.delete(usedId);
      }
      if (used.has(id)) return false;
      used.set(id, expiresAtSec);
      return true;
    },
  };
}
const defaultReplayStore = createMemoryReplayStore();

/** Always in fixed words, so nothing a visitor sent ends up in an app's logs. */
function refuse(code, error, more) {
  return { ok: false, code, error, ...more };
}

function hasCookie(headers, name) {
  const header = typeof headers?.get === "function"
    ? headers.get("cookie")
    : headers?.cookie;
  return typeof header === "string" &&
    header.split(";").some((pair) => pair.trim() === `${name}=1`);
}

export async function fetchAtmosphereLoginPublicJwk(
  atmosphereOrigin = ATMOSPHERE_ORIGIN,
  options = {},
) {
  return selectAtmosphereLoginPublicJwk(
    await fetchJwksWithKey(atmosphereOrigin, options),
    options.kid,
  );
}

/** The keys, asking again if the one we need is newer than our copy. */
async function fetchJwksWithKey(atmosphereOrigin, options) {
  const jwks = await fetchAtmosphereLoginJwks(atmosphereOrigin, options);
  if (!options.kid || options.cache === false || findKey(jwks, options.kid)) {
    return jwks;
  }
  return await fetchAtmosphereLoginJwks(atmosphereOrigin, {
    ...options,
    refresh: true,
  });
}

export async function fetchAtmosphereLoginPublicJwkForToken(
  token,
  atmosphereOrigin = ATMOSPHERE_ORIGIN,
  options = {},
) {
  const kid = readAtmosphereLoginTokenKid(token);
  if (!kid) {
    throw new Error(
      "Login with Atmosphere selection token did not include a kid",
    );
  }
  return await fetchAtmosphereLoginPublicJwk(atmosphereOrigin, {
    ...options,
    kid,
  });
}

export async function fetchAtmosphereLoginJwks(
  atmosphereOrigin = ATMOSPHERE_ORIGIN,
  options = {},
) {
  const url = new URL("/oauth/jwks.json", atmosphereOrigin);
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_JWKS_CACHE_TTL_MS;
  if (options.cache === false || cacheTtlMs <= 0) {
    return await requestJwks(url, options);
  }
  const cacheKey = url.toString();
  if (!jwksCache.has(cacheKey)) jwksCache.set(cacheKey, { askedAtMs: 0 });
  const cached = jwksCache.get(cacheKey);
  const nowMs = Date.now();
  const age = cached.jwks ? nowMs - cached.fetchedAtMs : Infinity;
  if (age < cacheTtlMs && !options.refresh) return cached.jwks;

  const usable = age < MAX_JWKS_AGE_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_JWKS_TIMEOUT_MS;
  const sinceAskedMs = nowMs - cached.askedAtMs;
  // Logins share one download. On edge runtimes it can die with the visitor who
  // started it, so nobody joins one that should have finished.
  if (!cached.request || sinceAskedMs >= timeoutMs) {
    if (usable && sinceAskedMs < Math.min(MIN_JWKS_REFRESH_MS, cacheTtlMs)) {
      return cached.jwks;
    }
    cached.askedAtMs = nowMs;
    const request = requestJwks(url, options, !usable).then((jwks) => {
      cached.jwks = jwks;
      cached.fetchedAtMs = Date.now();
      return jwks;
    }).finally(() => {
      if (cached.request === request) cached.request = null;
    });
    request.catch(() => {}); // Nobody may be waiting for it.
    cached.request = request;
  }
  // Nobody waits while there are keys that still work. The next login gets the
  // new ones.
  if (usable && !options.refresh) return cached.jwks;
  let timer;
  try {
    return await Promise.race([
      cached.request,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(jwksTimeout()), timeoutMs);
      }),
    ]);
  } catch (error) {
    if (usable) return cached.jwks;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function jwksTimeout() {
  return new Error("Login with Atmosphere JWKS request timed out");
}

async function requestJwks(url, options, retry = false) {
  const controller = new AbortController();
  const { signal } = controller;
  const timer = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_JWKS_TIMEOUT_MS,
  );
  try {
    return await downloadJwks(url, options, signal).catch(async (error) => {
      if (!retry || signal.aborted) throw error;
      await new Promise((resolve) => setTimeout(resolve, JWKS_RETRY_MS));
      return await downloadJwks(url, options, signal);
    });
  } catch (error) {
    throw signal.aborted ? jwksTimeout() : error;
  } finally {
    clearTimeout(timer);
  }
}

async function downloadJwks(url, options, signal) {
  let response;
  try {
    response = await (options.fetchImpl || fetch)(url, {
      signal,
      headers: { accept: "application/json" },
      // Edge runtimes don't have "error". A redirect still fails as not ok.
      redirect: "manual",
      // Next.js would otherwise be free to keep the first answer forever.
      next: { revalidate: 0 },
    });
  } catch (error) {
    throw new Error(
      `Login with Atmosphere JWKS request failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
  if (!response.ok) {
    throw new Error(
      `Login with Atmosphere JWKS request failed with ${response.status}`,
    );
  }
  const contentType = (response.headers.get("content-type") || "")
    .toLowerCase();
  if (
    !contentType.includes("application/json") &&
    !contentType.includes("application/jwk-set+json")
  ) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Login with Atmosphere JWKS response was not JSON");
  }
  const text = await readBoundedResponseText(
    response,
    options.maxResponseBytes ?? DEFAULT_JWKS_MAX_BYTES,
    signal,
  );
  let jwks;
  try {
    jwks = JSON.parse(text);
  } catch {
    throw new Error("Login with Atmosphere JWKS was not valid JSON");
  }
  if (!Array.isArray(jwks?.keys) || jwks.keys.length === 0) {
    throw new Error("Login with Atmosphere JWKS did not include a key");
  }
  return jwks;
}

export function clearAtmosphereLoginJwksCache() {
  jwksCache.clear();
}

function findKey(jwks, kid) {
  const keys = Array.isArray(jwks?.keys)
    ? jwks.keys.filter((key) =>
      key && typeof key === "object" && !Array.isArray(key)
    )
    : [];
  return kid ? keys.find((candidate) => candidate.kid === kid) : keys[0];
}

export function selectAtmosphereLoginPublicJwk(jwks, kid = null) {
  const key = findKey(jwks, kid);
  if (!key) {
    throw new Error(
      kid
        ? `Login with Atmosphere JWKS did not include key ${kid}`
        : "Login with Atmosphere JWKS did not include a key",
    );
  }
  return key;
}

export function readAtmosphereLoginTokenKid(token) {
  const header = readAtmosphereLoginTokenHeader(token);
  return typeof header.kid === "string" && header.kid.trim()
    ? header.kid
    : null;
}

export function readAtmosphereLoginTokenHeader(token) {
  if (
    typeof token !== "string" ||
    new TextEncoder().encode(token).byteLength > MAX_SELECTION_TOKEN_BYTES
  ) {
    throw new Error("Login with Atmosphere selection token is malformed");
  }
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0]) {
    throw new Error("Login with Atmosphere selection token is malformed");
  }
  try {
    const header = JSON.parse(textDecode(b64uDecode(parts[0])));
    if (!header || typeof header !== "object" || Array.isArray(header)) {
      throw new Error("invalid header");
    }
    return header;
  } catch {
    throw new Error("Login with Atmosphere selection token header is invalid");
  }
}

export async function verifyAtmosphereLoginCallback(options) {
  let params;
  try {
    // Node gives `/path?query`, without the origin.
    params = new URL(options.url, options.expectedReturnUri).searchParams;
  } catch {
    return refuse("invalid_request", "invalid callback URL", {
      params: new URLSearchParams(),
    });
  }
  const no = (code, error) => refuse(code, error, { params });
  if (
    ["selection_token", "client_id", "state"].some((key) =>
      params.getAll(key).length > 1
    )
  ) {
    return no("invalid_request", "duplicate callback parameter");
  }
  const token = params.get("selection_token");
  if (!token) return no("invalid_request", "missing selection_token");
  if (new TextEncoder().encode(token).byteLength > MAX_SELECTION_TOKEN_BYTES) {
    return no("invalid_token", "selection_token is too large");
  }
  if (!sameUrl(params.get("client_id"), options.expectedClientId)) {
    return no("wrong_client", "client_id parameter mismatch");
  }
  if (!options.expectedState) {
    return no("not_started", "missing expected state");
  }
  if (params.get("state") !== options.expectedState) {
    return no("not_started", "state parameter mismatch");
  }

  const result = await verifyAtmosphereSelectionToken({
    token,
    publicJwk: options.publicJwk,
    atmosphereOrigin: options.atmosphereOrigin,
    fetchImpl: options.fetchImpl,
    expectedIssuer: options.expectedIssuer,
    expectedAudience: options.expectedClientId,
    expectedState: options.expectedState,
    expectedReturnUri: options.expectedReturnUri,
    signup: options.signup,
    replayStore: options.replayStore,
    nowSec: options.nowSec,
    maxTokenAgeSec: options.maxTokenAgeSec,
  });
  return { ...result, params };
}

async function readBoundedResponseText(response, maxBytes, signal) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) {
    throw new Error("Login with Atmosphere JWKS response limit was invalid");
  }
  const rawLength = response.headers.get("content-length");
  if (rawLength) {
    const length = Number(rawLength);
    if (Number.isFinite(length) && length > maxBytes) {
      await response.body?.cancel().catch(() => {});
      throw new Error("Login with Atmosphere JWKS response was too large");
    }
  }
  if (!response.body) return "";
  const reader = response.body.getReader();
  const abort = () => {
    void reader.cancel().catch(() => {});
  };
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  signal?.addEventListener("abort", abort, { once: true });
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("Login with Atmosphere JWKS response was too large");
      }
      chunks.push(value);
    }
  } finally {
    signal?.removeEventListener("abort", abort);
    reader.releaseLock();
  }
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function verifyAtmosphereSelectionToken(options) {
  // Leaving one of these out would accept a token meant for another app.
  if (!options.expectedAudience) {
    return refuse("wrong_client", "missing expected audience");
  }
  if (!options.expectedState) {
    return refuse("not_started", "missing expected state");
  }
  if (!options.expectedReturnUri) {
    console.warn(
      "Login with Atmosphere: pass expectedReturnUri to check where the login was sent",
    );
  }
  const origin = options.atmosphereOrigin || options.expectedIssuer ||
    ATMOSPHERE_ORIGIN;
  const expectedIssuer = options.expectedIssuer || new URL(origin).origin;
  let publicJwk = options.publicJwk;
  if (!publicJwk) {
    let kid = null;
    try {
      kid = readAtmosphereLoginTokenKid(options.token);
    } catch {
      // Refused below, like one without a key ID.
    }
    if (!kid) return refuse("invalid_token", "malformed token");
    let jwks;
    try {
      jwks = await fetchJwksWithKey(origin, {
        fetchImpl: options.fetchImpl,
        kid,
      });
    } catch (cause) {
      return refuse("keys_unavailable", "JWKS unavailable", { cause });
    }
    publicJwk = findKey(jwks, kid);
    if (!publicJwk) return refuse("invalid_token", "unknown key");
  }
  const verified = await verifyEs256(options.token, publicJwk).catch(
    () => null,
  );
  if (!verified) return refuse("invalid_token", "invalid signature");
  // An app that didn't ask for signups could take one for a login.
  const isSignup = options.signup &&
    verified.header.typ === "atmosphere-signup+jwt";
  if (!isSignup && verified.header.typ !== "atmosphere-login+jwt") {
    return refuse("invalid_token", "unexpected token type", {
      claims: verified.payload,
    });
  }

  const claims = parseClaims(verified.payload, isSignup);
  if (!claims) {
    return refuse("invalid_token", "invalid claims", {
      claims: verified.payload,
    });
  }

  const no = (code, error, cause) => refuse(code, error, { claims, cause });
  const now = options.nowSec || Math.floor(Date.now() / 1000);
  if (claims.exp <= now) return no("expired", "expired token");
  if (claims.iat > now + CLOCK_ALLOWANCE_SEC) {
    return no("clock_behind", "token issued in the future");
  }
  const maxAge = options.maxTokenAgeSec || DEFAULT_MAX_TOKEN_AGE_SEC;
  if (claims.iat < now - maxAge) return no("expired", "token is too old");
  if (claims.iss !== expectedIssuer) {
    return no("invalid_token", "issuer mismatch");
  }
  if (!sameUrl(claims.aud, options.expectedAudience)) {
    return no("wrong_client", "audience mismatch");
  }
  if (claims.state !== options.expectedState) {
    return no("not_started", "state mismatch");
  }
  if (
    options.expectedReturnUri &&
    !sameUrl(claims.return_uri, options.expectedReturnUri)
  ) {
    return no("wrong_return_uri", "return URI mismatch");
  }
  const replayStore = options.replayStore || defaultReplayStore;
  try {
    if (replayStore.consume) {
      if (!await replayStore.consume(claims.jti, claims.exp)) {
        return no("replayed", "replayed token");
      }
    } else {
      if (await replayStore.has(claims.jti)) {
        return no("replayed", "replayed token");
      }
      await replayStore.add(claims.jti, claims.exp);
    }
  } catch (cause) {
    return no("store_unavailable", "replay store unavailable", cause);
  }
  return { ok: true, claims };
}

function parseClaims(value, isSignup) {
  if (
    !value ||
    typeof value.iss !== "string" ||
    typeof value.aud !== "string" ||
    typeof value.return_uri !== "string" ||
    typeof value.state !== "string" ||
    typeof value.app_name !== "string" ||
    typeof value.iat !== "number" ||
    typeof value.exp !== "number" ||
    typeof value.jti !== "string"
  ) {
    return null;
  }
  if (!(isSignup ? namesHost(value) : namesAccount(value))) return null;
  if (!value.state.trim()) return null;
  if (value.exp <= value.iat) return null;
  if (value.jti.length < 12) return null;
  if (!isSafeAbsoluteUrl(value.iss)) return null;
  if (!isSafeAbsoluteUrl(value.aud)) return null;
  if (!isSafeAbsoluteUrl(value.return_uri)) return null;
  if (value.scope !== undefined && typeof value.scope !== "string") {
    return null;
  }
  return value;
}

function namesHost({ signup_host }) {
  return typeof signup_host === "string" && isSafeAbsoluteUrl(signup_host);
}

function namesAccount({ sub, handle, pds_url }) {
  return typeof sub === "string" && sub.startsWith("did:") &&
    typeof handle === "string" && handle.trim() !== "" &&
    !handle.startsWith("@") &&
    (pds_url === undefined ||
      typeof pds_url === "string" && isSafeAbsoluteUrl(pds_url));
}

async function verifyEs256(jwt, publicJwk) {
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(textDecode(b64uDecode(encodedHeader)));
    payload = JSON.parse(textDecode(b64uDecode(encodedPayload)));
  } catch {
    return null;
  }
  if (header.alg !== "ES256") return null;
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    publicJwk,
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["verify"],
  );
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    publicKey,
    b64uDecode(encodedSignature),
    new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`),
  );
  return ok ? { header, payload } : null;
}

function b64uEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(
    /=+$/,
    "",
  );
}

function b64uDecode(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "====".slice(padded.length % 4);
  const binary = atob(padded + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function textDecode(bytes) {
  return new TextDecoder().decode(bytes);
}

function isSafeAbsoluteUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (url.protocol === "https:") return true;
  if (url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" ||
    host === "::1" || host === "[::1]";
}

/** The picker tidies addresses, so `https://a.example` comes back with a `/`. */
function sameUrl(one, other) {
  const [left, right] = [one, other].map((value) => {
    try {
      const url = new URL(value);
      url.hash = "";
      return url.toString();
    } catch {
      return null;
    }
  });
  return left !== null && left === right;
}
