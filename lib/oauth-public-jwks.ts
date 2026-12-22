import { parseJwkEnv, type PublicJsonWebKey } from "./jose.ts";
import { readAtmosphereLoginTokenKid } from "./atmosphere-login-verifier.ts";

/** Accept the original single public JWK or a JWKS during signing-key rotation. */
export function oauthPublicJwks(raw: string): { keys: PublicJsonWebKey[] } {
  const invalid = "Invalid OAuth public signing-key configuration";
  let config: JsonWebKey & { keys?: unknown };
  try {
    config = parseJwkEnv("OAUTH_PUBLIC_JWK", raw);
  } catch {
    // A JSON parser error can contain part of an accidentally pasted private key.
    throw new Error(invalid);
  }
  const isSet = "keys" in config;
  const entries: unknown = isSet ? config.keys : [config];
  if (!Array.isArray(entries) || entries.length === 0) throw new Error(invalid);
  const seen = new Set<string>();
  const keys = entries.map((entry: unknown): PublicJsonWebKey => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(invalid);
    }
    const { kty, crv, x, y, kid, alg, use, ext } = entry as PublicJsonWebKey;
    const coordinate = /^[A-Za-z0-9_-]{43}$/;
    if (
      kty !== "EC" || crv !== "P-256" ||
      typeof x !== "string" || !coordinate.test(x) ||
      typeof y !== "string" || !coordinate.test(y) ||
      (alg !== undefined && alg !== "ES256") ||
      (use !== undefined && use !== "sig") ||
      (ext !== undefined && typeof ext !== "boolean")
    ) throw new Error(invalid);
    if (isSet || kid !== undefined) {
      if (typeof kid !== "string" || !kid.trim() || seen.has(kid)) {
        throw new Error(invalid);
      }
      seen.add(kid);
    }
    // Only these EC public fields may appear on either discovery endpoint.
    return { kty, crv, x, y, kid, alg, use, ext };
  });
  return { keys };
}

/** Every key a login link may be signed with, including the one used before
 * login links had their own, so links already on their way still check out. */
export function loginSelectionPublicJwks(
  clientKeys: string | undefined,
  selectionKeys: string | undefined,
  clientKid?: string,
): { keys: PublicJsonWebKey[] } {
  const own = selectionKeys ? oauthPublicJwks(selectionKeys).keys : [];
  const client = clientKeys ? oauthPublicJwks(clientKeys).keys : [];
  if (own.length === 0) return { keys: client };
  const taken = new Set(own.map((key) => key.kid));
  return {
    keys: [
      ...own,
      ...client.map((key) => ({ ...key, kid: key.kid ?? clientKid }))
        .filter((key) => key.kid && !taken.has(key.kid)),
    ],
  };
}

export function oauthSelectionPublicKey(
  keys: PublicJsonWebKey[],
  token: string,
): PublicJsonWebKey | undefined {
  // The legacy single-JWK verifier also accepts a configured key without a kid.
  if (keys.length === 1 && keys[0].kid === undefined) return keys[0];
  const kid = readAtmosphereLoginTokenKid(token);
  return kid ? keys.find((key) => key.kid === kid) : undefined;
}

export function oauthJwksResponse(
  raw: string | undefined,
  selection?: { publicJwk: string | undefined; clientKid?: string },
): Response {
  const headers = { "content-type": "application/json; charset=utf-8" };
  if (!raw) return Response.json({ keys: [] }, { headers });
  try {
    const published = selection
      ? loginSelectionPublicJwks(raw, selection.publicJwk, selection.clientKid)
      : oauthPublicJwks(raw);
    return new Response(JSON.stringify(published, null, 2), {
      headers: {
        ...headers,
        "cache-control": "public, max-age=60, s-maxage=300",
        "access-control-allow-origin": "*",
      },
    });
  } catch {
    console.error("[oauth] invalid public JWK configuration");
    return Response.json({ error: "jwks_unavailable" }, {
      status: 500,
      headers,
    });
  }
}
