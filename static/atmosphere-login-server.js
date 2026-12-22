/**
 * Login with Atmosphere 1.0.0, for the server of an app that offers it.
 *
 * Runs anywhere with web-standard `fetch` and `crypto`: Node 20 or later, Deno,
 * Bun and edge runtimes. It has no dependencies, so save a copy in your project.
 *
 *   const login = createAtmosphereLogin({ clientId, returnUri });
 *   const { url, cookie } = login.start();        // send the person to `url`
 *   const result = await login.finish(request);   // when they come back
 *
 * A result only says which account the person chose. It isn't proof that the
 * account is theirs: always finish with your own AT Protocol OAuth.
 */
const ATMOSPHERE_ORIGIN = "https://login.atmosphereaccount.com";
const STATE_COOKIE = "atmosphere_login_";
const STATE_COOKIE_MAX_AGE_SEC = 15 * 60;
const MAX_REMEMBERED_TOKENS = 10_000;
const DEFAULT_MAX_TOKEN_AGE_SEC = 5 * 60;
const DEFAULT_JWKS_TIMEOUT_MS = 3000;
const DEFAULT_JWKS_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_JWKS_MAX_BYTES = 64 * 1024;
const MAX_SELECTION_TOKEN_BYTES = 8 * 1024;
// Someone sending made-up tokens can't make us ask for the keys over and over.
const MIN_JWKS_REFRESH_MS = 30 * 1000;
const jwksCache = new Map();
const jwksRequests = new Map();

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
 * @typedef {{ ok: true, account: ChosenAccount, claims: any, cookie: string }
 *   | { ok: false, error: string, cancelled: boolean, cookie: string | null }
 * } AtmosphereLoginResult
 */

/** Everything an app's server needs for Login with Atmosphere.
 * @param {AtmosphereLoginOptions} options */
export function createAtmosphereLogin(options) {
  for (const key of ["clientId", "returnUri"]) {
    if (!options?.[key] || !isSafeAbsoluteUrl(options[key])) {
      throw new Error(`Login with Atmosphere needs a full ${key} address`);
    }
  }
  const { clientId, returnUri, scope, replayStore, fetchImpl } = options;
  const atmosphereOrigin = new URL(
    options.atmosphereOrigin || ATMOSPHERE_ORIGIN,
  ).origin;
  // Only an https address may use the cookie name other subdomains can't set.
  const secure = new URL(returnUri).protocol === "https:";
  const cookieName = (state) =>
    `${secure ? "__Host-" : ""}${STATE_COOKIE}${state}`;
  const cookieFlags = (maxAge) =>
    `Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${
      secure ? "; Secure" : ""
    }`;

  return {
    /** Send the person to `url`, and set `cookie` on the same response.
     * @returns {{ url: string, cookie: string, state: string }} */
    start() {
      const state = b64uEncode(crypto.getRandomValues(new Uint8Array(24)));
      const url = new URL("/login/select", atmosphereOrigin);
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("return_uri", returnUri);
      url.searchParams.set("state", state);
      if (scope) url.searchParams.set("scope", scope);
      return {
        url: url.toString(),
        state,
        cookie: `${cookieName(state)}=1; ${
          cookieFlags(STATE_COOKIE_MAX_AGE_SEC)
        }`,
      };
    },

    /** Check the request that came back to `returnUri`. Takes a web `Request`,
     * or a Node one (`{ url, headers }`). Set `cookie` on your response.
     * @param {{ url: string, headers: any }} request
     * @returns {Promise<AtmosphereLoginResult>} */
    async finish(request) {
      const fail = (error, cookie = null, cancelled = false) => ({
        ok: false,
        error,
        cancelled,
        cookie,
      });
      let params;
      try {
        params = new URL(request.url, returnUri).searchParams;
      } catch {
        return fail("invalid callback URL");
      }
      const state = params.get("state") || "";
      if (
        !/^[A-Za-z0-9_-]{32}$/.test(state) ||
        !hasCookie(request.headers, cookieName(state))
      ) return fail("login was not started in this browser");
      const cookie = `${cookieName(state)}=; ${cookieFlags(0)}`;
      if (params.has("error")) {
        const cancelled = params.get("error") === "access_denied";
        return fail(
          cancelled ? "cancelled" : "login failed",
          cookie,
          cancelled,
        );
      }
      let result;
      try {
        result = await verifyAtmosphereLoginCallback({
          url: `${returnUri.split("#")[0].split("?")[0]}?${params}`,
          atmosphereOrigin,
          expectedClientId: clientId,
          expectedReturnUri: returnUri,
          expectedState: state,
          replayStore,
          fetchImpl,
        });
      } catch (error) {
        return fail(
          error instanceof Error ? error.message : "login failed",
          cookie,
        );
      }
      if (!result.ok) return fail(result.error, cookie);
      const { claims } = result;
      return {
        ok: true,
        account: {
          did: claims.sub,
          handle: claims.handle,
          pdsUrl: claims.pds_url || null,
        },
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
  const jwks = await fetchAtmosphereLoginJwks(atmosphereOrigin, options);
  try {
    return selectAtmosphereLoginPublicJwk(jwks, options.kid);
  } catch (error) {
    if (!options.kid || options.cache === false) throw error;
    const refreshed = await fetchAtmosphereLoginJwks(atmosphereOrigin, {
      ...options,
      refresh: true,
    });
    return selectAtmosphereLoginPublicJwk(refreshed, options.kid);
  }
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
  const cached = jwksCache.get(cacheKey);
  if (cached) {
    const age = Date.now() - cached.fetchedAtMs;
    const maxAge = options.refresh
      ? Math.min(MIN_JWKS_REFRESH_MS, cacheTtlMs)
      : cacheTtlMs;
    if (age < maxAge) return cached.jwks;
  }
  let request = jwksRequests.get(cacheKey);
  if (!request) {
    request = requestJwks(url, options).then((jwks) => {
      jwksCache.set(cacheKey, { jwks, fetchedAtMs: Date.now() });
      return jwks;
    }).finally(() => jwksRequests.delete(cacheKey));
    jwksRequests.set(cacheKey, request);
  }
  try {
    return await request;
  } catch (error) {
    // The keys rarely change, so the last ones beat no login at all.
    if (cached) return cached.jwks;
    throw error;
  }
}

async function requestJwks(url, options) {
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_JWKS_TIMEOUT_MS;
  const controller = typeof AbortController === "function"
    ? new AbortController()
    : null;
  const timeoutId = controller && Number.isFinite(timeoutMs) && timeoutMs > 0
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;
  let response;
  try {
    response = await fetchImpl(url, {
      signal: controller?.signal,
      headers: { accept: "application/json" },
      // Edge runtimes don't have "error". A redirect still fails as not ok.
      redirect: "manual",
      // Next.js would otherwise be free to keep the first answer forever.
      next: { revalidate: 0 },
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Login with Atmosphere JWKS request timed out");
    }
    throw new Error(
      `Login with Atmosphere JWKS request failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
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
  const bodyTimeoutId =
    controller && Number.isFinite(timeoutMs) && timeoutMs > 0
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;
  let text;
  try {
    text = await readBoundedResponseText(
      response,
      options.maxResponseBytes ?? DEFAULT_JWKS_MAX_BYTES,
      controller?.signal,
    );
  } catch (error) {
    if (controller?.signal.aborted) {
      throw new Error("Login with Atmosphere JWKS request timed out");
    }
    throw error;
  } finally {
    if (bodyTimeoutId !== null) clearTimeout(bodyTimeoutId);
  }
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
  jwksRequests.clear();
}

export function selectAtmosphereLoginPublicJwk(jwks, kid = null) {
  const keys = Array.isArray(jwks?.keys)
    ? jwks.keys.filter((key) =>
      key && typeof key === "object" && !Array.isArray(key)
    )
    : [];
  const key = kid ? keys.find((candidate) => candidate.kid === kid) : keys[0];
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
  let url;
  try {
    url = typeof options.url === "string"
      ? new URL(options.url)
      : new URL(options.url);
  } catch {
    return {
      ok: false,
      error: "invalid callback URL",
      params: new URLSearchParams(),
    };
  }
  const params = url.searchParams;
  if (
    ["selection_token", "client_id", "state"].some((key) =>
      params.getAll(key).length > 1
    )
  ) {
    return { ok: false, error: "duplicate callback parameter", params };
  }
  const token = params.get("selection_token");
  const clientId = params.get("client_id");
  const state = params.get("state");
  if (!token) return { ok: false, error: "missing selection_token", params };
  if (new TextEncoder().encode(token).byteLength > MAX_SELECTION_TOKEN_BYTES) {
    return { ok: false, error: "selection_token is too large", params };
  }
  if (clientId !== options.expectedClientId) {
    return { ok: false, error: "client_id parameter mismatch", params };
  }
  if (!options.expectedState) {
    return { ok: false, error: "missing expected state", params };
  }
  if (state !== options.expectedState) {
    return { ok: false, error: "state parameter mismatch", params };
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
    replayStore: options.replayStore,
    nowSec: options.nowSec,
    maxTokenAgeSec: options.maxTokenAgeSec,
  });

  if (!result.ok) {
    return {
      ok: false,
      error: result.error,
      claims: result.claims,
      params,
    };
  }
  return { ok: true, claims: result.claims, params };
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
    return { ok: false, error: "missing expected audience" };
  }
  if (!options.expectedState) {
    return { ok: false, error: "missing expected state" };
  }
  if (!options.expectedReturnUri) {
    console.warn(
      "Login with Atmosphere: pass expectedReturnUri to check where the login was sent",
    );
  }
  const origin = options.atmosphereOrigin || options.expectedIssuer ||
    ATMOSPHERE_ORIGIN;
  const expectedIssuer = options.expectedIssuer || new URL(origin).origin;
  const publicJwk = options.publicJwk ||
    await fetchAtmosphereLoginPublicJwkForToken(options.token, origin, {
      fetchImpl: options.fetchImpl,
    });
  const verified = await verifyEs256(options.token, publicJwk).catch(
    () => null,
  );
  if (!verified) return { ok: false, error: "invalid signature" };
  if (verified.header.typ !== "atmosphere-login+jwt") {
    return {
      ok: false,
      error: "unexpected token type",
      claims: verified.payload,
    };
  }

  const claims = parseAtmosphereSelectionClaims(verified.payload);
  if (!claims) {
    return { ok: false, error: "invalid claims", claims: verified.payload };
  }

  const now = options.nowSec || Math.floor(Date.now() / 1000);
  if (claims.exp <= now) {
    return { ok: false, error: "expired token", claims };
  }
  if (claims.iat > now + 30) {
    return { ok: false, error: "token issued in the future", claims };
  }
  const maxAge = options.maxTokenAgeSec || DEFAULT_MAX_TOKEN_AGE_SEC;
  if (claims.iat < now - maxAge) {
    return { ok: false, error: "token is too old", claims };
  }
  if (claims.iss !== expectedIssuer) {
    return { ok: false, error: "issuer mismatch", claims };
  }
  if (claims.aud !== options.expectedAudience) {
    return { ok: false, error: "audience mismatch", claims };
  }
  if (claims.state !== options.expectedState) {
    return { ok: false, error: "state mismatch", claims };
  }
  if (options.expectedReturnUri) {
    const claimReturnUri = normalizeUrl(claims.return_uri);
    const expectedReturnUri = normalizeUrl(options.expectedReturnUri);
    if (!claimReturnUri || !expectedReturnUri) {
      return { ok: false, error: "return URI mismatch", claims };
    }
    if (claimReturnUri !== expectedReturnUri) {
      return { ok: false, error: "return URI mismatch", claims };
    }
  }
  const replayStore = options.replayStore || defaultReplayStore;
  if (replayStore.consume) {
    if (!await replayStore.consume(claims.jti, claims.exp)) {
      return { ok: false, error: "replayed token", claims };
    }
  } else {
    if (await replayStore.has(claims.jti)) {
      return { ok: false, error: "replayed token", claims };
    }
    await replayStore.add(claims.jti, claims.exp);
  }
  return { ok: true, claims };
}

function parseAtmosphereSelectionClaims(value) {
  if (
    !value ||
    typeof value.iss !== "string" ||
    typeof value.aud !== "string" ||
    typeof value.sub !== "string" ||
    typeof value.handle !== "string" ||
    typeof value.return_uri !== "string" ||
    typeof value.state !== "string" ||
    typeof value.app_name !== "string" ||
    typeof value.iat !== "number" ||
    typeof value.exp !== "number" ||
    typeof value.jti !== "string"
  ) {
    return null;
  }
  if (!value.sub.startsWith("did:")) return null;
  if (!value.handle.trim() || value.handle.startsWith("@")) return null;
  if (!value.state.trim()) return null;
  if (value.exp <= value.iat) return null;
  if (value.jti.length < 12) return null;
  if (!isSafeAbsoluteUrl(value.iss)) return null;
  if (!isSafeAbsoluteUrl(value.aud)) return null;
  if (!isSafeAbsoluteUrl(value.return_uri)) return null;
  if (value.scope !== undefined && typeof value.scope !== "string") {
    return null;
  }
  if (value.pds_url !== undefined) {
    if (typeof value.pds_url !== "string") return null;
    if (!isSafeAbsoluteUrl(value.pds_url)) return null;
  }
  return value;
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

function normalizeUrl(value) {
  try {
    const url = new URL(value);
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}
