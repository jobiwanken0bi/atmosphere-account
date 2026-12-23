/**
 * Centralised environment-variable access. Returns `undefined` instead of
 * throwing when a permission denied error occurs, so server modules that
 * are eagerly imported in dev (without --allow-env) don't crash startup.
 */

function safeGet(key: string): string | undefined {
  try {
    return Deno.env.get(key);
  } catch {
    return undefined;
  }
}

/** True when this process is running on hosted infrastructure.
 *  Used to reject dev fallbacks that would silently create local-only state
 *  in production. */
export const IS_HOSTED_RUNTIME = !!(safeGet("DENO_DEPLOYMENT_ID") ??
  safeGet("DENO_REGION") ??
  safeGet("VERCEL") ??
  safeGet("FLY_APP_NAME") ??
  safeGet("RAILWAY_PROJECT_ID") ??
  safeGet("RAILWAY_ENVIRONMENT_ID") ??
  safeGet("RENDER") ??
  safeGet("NETLIFY") ??
  safeGet("K_SERVICE"));

/** Railway's edge overwrites `X-Real-IP` with the visitor's own address. */
export const BEHIND_RAILWAY_EDGE = !!(safeGet("RAILWAY_PROJECT_ID") ??
  safeGet("RAILWAY_ENVIRONMENT_ID"));

const RAW_SITE_URL = safeGet("FRESH_PUBLIC_SITE_URL");
const RAW_LOGIN_SITE_URL = safeGet("FRESH_PUBLIC_LOGIN_URL") ??
  safeGet("LOGIN_SITE_URL");
const EXPLICIT_PRODUCTION = safeGet("DENO_ENV") === "production";
const CANONICAL_SITE_ORIGIN = "https://atmosphereaccount.com";

function isCanonicalSiteOrigin(value: string): boolean {
  return value === CANONICAL_SITE_ORIGIN;
}

/** atproto / RFC 8252 forbid `localhost` as a redirect host for confidential
 *  clients (only loopback IPs like 127.0.0.1 are allowed, and even then only
 *  in dev). If a hosted deployment ends up with a localhost-shaped SITE_URL,
 *  ignore it and fall back to the canonical production origin so we don't
 *  publish a broken client_id / redirect_uri. */
function isLocalhostUrl(u: string | undefined): boolean {
  if (!u) return false;
  try {
    const host = new URL(u).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

export const SITE_URL: string = (() => {
  if (RAW_SITE_URL && !(IS_HOSTED_RUNTIME && isLocalhostUrl(RAW_SITE_URL))) {
    return validatedPublicOrigin(
      "FRESH_PUBLIC_SITE_URL",
      RAW_SITE_URL,
      IS_HOSTED_RUNTIME || EXPLICIT_PRODUCTION,
    );
  }
  if (IS_HOSTED_RUNTIME && isLocalhostUrl(RAW_SITE_URL)) {
    console.warn(
      `[env] FRESH_PUBLIC_SITE_URL is set to ${RAW_SITE_URL} on a hosted ` +
        `deployment. Ignoring and falling back to https://atmosphereaccount.com. ` +
        `Update the env var in your hosting provider's dashboard to remove ` +
        `this warning (and to support custom domains).`,
    );
  }
  return "https://atmosphereaccount.com";
})();

// Use the configured deployment origin, never an incoming Host header.
export const IS_STAGING = SITE_URL === "https://staging.atmosphereaccount.com";

export const LOGIN_SITE_URL: string = (() => {
  if (
    RAW_LOGIN_SITE_URL &&
    !(IS_HOSTED_RUNTIME && isLocalhostUrl(RAW_LOGIN_SITE_URL))
  ) {
    return validatedPublicOrigin(
      "FRESH_PUBLIC_LOGIN_URL/LOGIN_SITE_URL",
      RAW_LOGIN_SITE_URL,
      IS_HOSTED_RUNTIME || EXPLICIT_PRODUCTION,
    );
  }
  if (IS_HOSTED_RUNTIME && isLocalhostUrl(RAW_LOGIN_SITE_URL)) {
    console.warn(
      `[env] FRESH_PUBLIC_LOGIN_URL/LOGIN_SITE_URL is set to ${RAW_LOGIN_SITE_URL} ` +
        `on a hosted deployment. Ignoring and falling back to ` +
        `https://login.atmosphereaccount.com.`,
    );
  }
  return IS_HOSTED_RUNTIME ? "https://login.atmosphereaccount.com" : SITE_URL;
})();

export const IS_DEV = !IS_HOSTED_RUNTIME &&
  !EXPLICIT_PRODUCTION &&
  (!RAW_SITE_URL || !isCanonicalSiteOrigin(SITE_URL));
export const IS_LOCAL_DEV = IS_DEV && isLocalhostUrl(SITE_URL);

export const OAUTH_PRIVATE_JWK = safeGet("OAUTH_PRIVATE_JWK");
export const OAUTH_PUBLIC_JWK = safeGet("OAUTH_PUBLIC_JWK");
export const OAUTH_KID = safeGet("OAUTH_KID");

/** The key hosts knew us by before. A login made with it can't change keys, so
 * this one stays until those logins are over. */
export const OAUTH_PREVIOUS_PRIVATE_JWK = safeGet("OAUTH_PREVIOUS_PRIVATE_JWK");
export const OAUTH_PREVIOUS_KID = safeGet("OAUTH_PREVIOUS_KID");

/**
 * The key that signs login links for apps. Hosts never see it, and the key
 * hosts know us by never signs a login link, so losing one doesn't lose both.
 * Until all three are set, the key above does both jobs.
 */
export const LOGIN_SELECTION_PRIVATE_JWK = safeGet(
  "LOGIN_SELECTION_PRIVATE_JWK",
);
export const LOGIN_SELECTION_PUBLIC_JWK = safeGet("LOGIN_SELECTION_PUBLIC_JWK");
export const LOGIN_SELECTION_KID = safeGet("LOGIN_SELECTION_KID");

/** Transactional delivery used by host contact-email verification. */
export const COMAIL_API_KEY = safeGet("COMAIL_API_KEY");
export const COMAIL_SENDER_DID = safeGet("COMAIL_SENDER_DID");
export const HOST_CLAIM_EMAIL_FROM = safeGet("HOST_CLAIM_EMAIL_FROM");

function hostedSecret(key: string, devFallback: string): string {
  const value = safeGet(key);
  if (value) {
    return validateSecretStrength(
      key,
      value,
      IS_HOSTED_RUNTIME || EXPLICIT_PRODUCTION,
    );
  }
  if (IS_HOSTED_RUNTIME || EXPLICIT_PRODUCTION) {
    throw new Error(`${key} is required in hosted/production environments.`);
  }
  return devFallback;
}

function validateSecretStrength(
  key: string,
  value: string,
  production: boolean,
): string {
  if (production && new TextEncoder().encode(value).byteLength < 32) {
    throw new Error(`${key} must contain at least 32 bytes in production.`);
  }
  return value;
}

function validatedPublicOrigin(
  key: string,
  value: string,
  production: boolean,
): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${key} must be an absolute HTTP(S) origin.`);
  }
  if (
    url.username || url.password ||
    (url.pathname !== "/" && url.pathname !== "") || url.search || url.hash
  ) {
    throw new Error(`${key} must not contain credentials, a path, or a query.`);
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && !production)) {
    throw new Error(`${key} must use HTTPS in production.`);
  }
  return url.origin;
}

export function validateSecretStrengthForTest(
  value: string,
  production: boolean,
): string {
  return validateSecretStrength("TEST_SECRET", value, production);
}

export function validatedPublicOriginForTest(
  value: string,
  production: boolean,
): string {
  return validatedPublicOrigin("TEST_ORIGIN", value, production);
}

export function isCanonicalSiteOriginForTest(value: string): boolean {
  return isCanonicalSiteOrigin(value);
}

export function sessionSecret(): string {
  return hostedSecret("SESSION_SECRET", "dev-only-not-secret");
}

/** Every secret we accept. The first one signs, the rest are only for reading
 * what's already out there, so changing it doesn't log everyone out. */
export function sessionSecrets(): string[] {
  const others = (safeGet("SESSION_SECRET_PREVIOUS") ?? "")
    .split(",")
    .map((secret) => secret.trim())
    .filter((secret) => secret.length > 0)
    .map((secret) =>
      validateSecretStrength(
        "SESSION_SECRET_PREVIOUS",
        secret,
        IS_HOSTED_RUNTIME || EXPLICIT_PRODUCTION,
      )
    );
  return [sessionSecret(), ...others];
}

/** Stable HMAC key for durable host contact-email evidence. Keep this
 * independent from session-cookie rotation in production. */
export function hostClaimEvidenceSecret(): string {
  return hostClaimEvidenceSecretForRuntime(
    safeGet("HOST_CLAIM_EVIDENCE_SECRET"),
    IS_HOSTED_RUNTIME || EXPLICIT_PRODUCTION,
    sessionSecret(),
  );
}

export function hostClaimEvidenceSecretIsConfigured(): boolean {
  return hostClaimEvidenceSecretIsConfiguredForRuntime(
    safeGet("HOST_CLAIM_EVIDENCE_SECRET"),
    IS_HOSTED_RUNTIME || EXPLICIT_PRODUCTION,
  );
}

function hostClaimEvidenceSecretIsConfiguredForRuntime(
  value: string | undefined,
  production: boolean,
): boolean {
  if (!value) return false;
  try {
    hostClaimEvidenceSecretForRuntime(
      value,
      production,
      "",
    );
    return true;
  } catch {
    return false;
  }
}

function hostClaimEvidenceSecretForRuntime(
  value: string | undefined,
  production: boolean,
  devFallback: string,
): string {
  if (value) {
    // This key protects durable mailbox fingerprints, not disposable local
    // session state. An explicitly configured value must always be a real
    // cryptographic secret, even when the runtime was classified as dev.
    if (new TextEncoder().encode(value).byteLength < 32) {
      throw new Error(
        "HOST_CLAIM_EVIDENCE_SECRET must contain at least 32 bytes.",
      );
    }
    return value;
  }
  if (production) {
    throw new Error(
      "HOST_CLAIM_EVIDENCE_SECRET is required in hosted/production environments.",
    );
  }
  return devFallback;
}

export function hostClaimEvidenceSecretForTest(
  value: string | undefined,
  production: boolean,
  devFallback: string,
): string {
  return hostClaimEvidenceSecretForRuntime(value, production, devFallback);
}

export function hostClaimEvidenceSecretIsConfiguredForTest(
  value: string | undefined,
  production: boolean,
): boolean {
  return hostClaimEvidenceSecretIsConfiguredForRuntime(value, production);
}

export const ATMOSPHERE_DID = safeGet("ATMOSPHERE_DID");

/**
 * Comma-separated list of DIDs allowed to access /admin and the
 * /api/admin/* endpoints. The signed-in OAuth session DID must match
 * one of these for admin middleware to let the request through. If
 * unset, /admin is effectively unreachable (good default for forks).
 */
export const ADMIN_DIDS: string[] = (safeGet("ADMIN_DIDS") ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter((s) => s.length > 0);

/**
 * Server-side secret used to hash reporter IPs before storing them.
 * The hashes are used for 24h dedup + soft rate-limit only — they
 * never leave the server. Falls back to `SESSION_SECRET` so deployments
 * still get *some* salt instead of an empty key, but operators should
 * set a dedicated value so rotating one secret doesn't break the
 * other.
 */
export function reportIpSecret(): string {
  return safeGet("REPORT_IP_SECRET") ?? sessionSecret();
}

export const TURSO_DATABASE_URL = safeGet("TURSO_DATABASE_URL");
export const TURSO_AUTH_TOKEN = safeGet("TURSO_AUTH_TOKEN");

export const JETSTREAM_URL = safeGet("JETSTREAM_URL") ??
  "wss://jetstream2.us-east.bsky.network/subscribe";

function positiveIntEnv(key: string, fallback: number): number {
  const value = safeGet(key);
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const ATPROTO_FETCH_TIMEOUT_MS = positiveIntEnv(
  "ATPROTO_FETCH_TIMEOUT_MS",
  10_000,
);

export function siteOrigin(): string {
  return SITE_URL.replace(/\/$/, "");
}

export function loginOrigin(): string {
  return LOGIN_SITE_URL.replace(/\/$/, "");
}

export function clientId(): string {
  return `${siteOrigin()}/oauth/client-metadata.json`;
}

export function clientIdForOrigin(origin: string): string {
  return `${origin.replace(/\/$/, "")}/oauth/client-metadata.json`;
}

export function redirectUri(): string {
  return `${siteOrigin()}/oauth/callback`;
}

export function redirectUriForOrigin(origin: string): string {
  return `${origin.replace(/\/$/, "")}/oauth/callback`;
}

/** The keys hosts check us by. Apps read /oauth/jwks.json. */
export const CLIENT_JWKS_PATH = "/oauth/client-jwks.json";

export function jwksUriForOrigin(origin: string): string {
  return `${origin.replace(/\/$/, "")}${CLIENT_JWKS_PATH}`;
}
