/**
 * Minimal JWT/JWK helpers built on Web Crypto. Used for atproto OAuth
 * confidential client assertions, DPoP proofs, and HMAC-signed cookies.
 *
 * Supports only the algorithms we actually need:
 *   - ES256  (ECDSA P-256, raw r||s signature for JWTs)
 *   - HS256  (HMAC-SHA256, for cookie signing)
 */

export function b64uEncode(input: ArrayBuffer | Uint8Array | string): string {
  let bytes: Uint8Array;
  if (typeof input === "string") {
    bytes = new TextEncoder().encode(input);
  } else if (input instanceof Uint8Array) {
    bytes = input;
  } else {
    bytes = new Uint8Array(input);
  }
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(
    /=+$/,
    "",
  );
}

export function b64uDecode(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "====".slice(padded.length % 4);
  const binary = atob(padded + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function randomB64u(byteLen = 32): string {
  return b64uEncode(crypto.getRandomValues(new Uint8Array(byteLen)));
}

export async function sha256B64u(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return b64uEncode(digest);
}

/* ---------------- ES256 (ECDSA P-256) ---------------- */

export function importEs256PrivateKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
}

export function importEs256PublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["verify"],
  );
}

/**
 * Strip common wrapping artifacts that creep in when env values are
 * pasted between shells, .env files, and provider UIs:
 *   - leading/trailing whitespace
 *   - matched surrounding single or double quotes
 * Then validate the result looks like a JSON object before parsing.
 *
 * This catches the most common production foot-gun where a JWK env
 * value loses its outer quotes (and sometimes its braces) during
 * copy/paste, and replaces an opaque `JSON.parse` error with a clear,
 * actionable one.
 */
export function parseJwkEnv(varName: string, raw: string): JsonWebKey {
  let s = raw.trim();
  if (
    s.length >= 2 &&
    ((s.startsWith("'") && s.endsWith("'")) ||
      (s.startsWith('"') && s.endsWith('"')))
  ) {
    s = s.slice(1, -1).trim();
  }
  if (!s.startsWith("{") || !s.endsWith("}")) {
    throw new Error(
      `${varName} is not a valid JSON object. ` +
        `Expected it to start with '{' and end with '}'. ` +
        `Got length=${s.length}. ` +
        `If you copied this from \`deno task gen:oauth-key\`, paste the ` +
        `raw JSON object including the surrounding braces, with no extra ` +
        `quotes around it.`,
    );
  }
  try {
    return JSON.parse(s) as JsonWebKey;
  } catch (err) {
    throw new Error(
      `${varName} could not be parsed as JSON: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
}

const signingKeys = new Map<string, Promise<CryptoKey>>();

/** A signing key from its environment variable, imported once. */
export function loadSigningKey(
  varName:
    | "OAUTH_PRIVATE_JWK"
    | "OAUTH_PREVIOUS_PRIVATE_JWK"
    | "LOGIN_SELECTION_PRIVATE_JWK",
  privateJwkJson: string,
): Promise<CryptoKey> {
  let key = signingKeys.get(privateJwkJson);
  if (!key) {
    key = importEs256PrivateKey(parseJwkEnv(varName, privateJwkJson));
    signingKeys.set(privateJwkJson, key);
  }
  return key;
}

export async function generateEs256KeyPair(): Promise<{
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
}> {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return {
    privateKey: pair.privateKey,
    publicKey: pair.publicKey,
    privateJwk,
    publicJwk,
  };
}

interface SignEs256Options {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  privateKey: CryptoKey;
}

export async function signEs256({
  header,
  payload,
  privateKey,
}: SignEs256Options): Promise<string> {
  const finalHeader = { ...header, alg: "ES256" };
  const encodedHeader = b64uEncode(JSON.stringify(finalHeader));
  const encodedPayload = b64uEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const sigBuf = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${b64uEncode(sigBuf)}`;
}

export async function verifyEs256(
  jwt: string,
  publicJwk: JsonWebKey,
): Promise<
  { header: Record<string, unknown>; payload: Record<string, unknown> } | null
> {
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(
      new TextDecoder().decode(b64uDecode(encodedHeader)),
    ) as Record<string, unknown>;
    payload = JSON.parse(
      new TextDecoder().decode(b64uDecode(encodedPayload)),
    ) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (header.alg !== "ES256") return null;
  const publicKey = await importEs256PublicKey(publicJwk);
  let signature: Uint8Array;
  try {
    signature = b64uDecode(encodedSignature);
  } catch {
    return null;
  }
  const signatureBuf = new ArrayBuffer(signature.byteLength);
  new Uint8Array(signatureBuf).set(signature);
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    publicKey,
    signatureBuf,
    new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`),
  );
  return ok ? { header, payload } : null;
}

/** Public JWK (no private key components) usable in DPoP `jwk` header. */
export type PublicJsonWebKey = JsonWebKey & { kid?: string };

export function publicJwkOnly(jwk: JsonWebKey): PublicJsonWebKey {
  const source = jwk as PublicJsonWebKey;
  const { kty, crv, x, y, e, n, alg, ext, kid, use } = source;
  const out: PublicJsonWebKey = { kty, crv, x, y };
  if (e) out.e = e;
  if (n) out.n = n;
  // These fields describe the public key and are safe/necessary in a JWKS.
  // Private key material (`d`, and RSA CRT fields) is deliberately omitted
  // even if an operator accidentally supplies a private JWK to a public-key
  // endpoint.
  if (alg) out.alg = alg;
  if (typeof ext === "boolean") out.ext = ext;
  if (kid) out.kid = kid;
  if (use) out.use = use;
  return out;
}

/* ---------------- HMAC (HS256) for cookies ---------------- */

const _hmacKeys = new Map<string, Promise<CryptoKey>>();

async function hmacKey(secret: string): Promise<CryptoKey> {
  let key = _hmacKeys.get(secret);
  if (!key) {
    key = crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"],
    );
    _hmacKeys.set(secret, key);
  }
  return await key;
}

export async function hmacSign(secret: string, data: string): Promise<string> {
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(data),
  );
  return b64uEncode(sig);
}

/** Given several secrets, any one of them will do. */
export async function hmacVerify(
  secrets: string | string[],
  data: string,
  signature: string,
): Promise<boolean> {
  let sig: Uint8Array;
  try {
    sig = b64uDecode(signature);
  } catch {
    return false;
  }
  const sigBuf = new ArrayBuffer(sig.byteLength);
  new Uint8Array(sigBuf).set(sig);
  const signed = new TextEncoder().encode(data);
  for (const secret of [secrets].flat()) {
    const key = await hmacKey(secret);
    if (await crypto.subtle.verify("HMAC", key, sigBuf, signed)) return true;
  }
  return false;
}
