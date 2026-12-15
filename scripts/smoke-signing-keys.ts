import { oauthPublicJwks } from "../lib/oauth-public-jwks.ts";
import { importEs256PublicKey } from "../lib/jose.ts";

/** Validate the bytes that were actually published, including every key. */
export async function signingKeysFingerprint(
  document: unknown,
): Promise<string> {
  if (
    !document || typeof document !== "object" || !("keys" in document) ||
    !Array.isArray(document.keys) || document.keys.length === 0
  ) {
    throw new Error("Missing public signing keys");
  }
  const publicFields = new Set([
    "kty",
    "crv",
    "x",
    "y",
    "kid",
    "alg",
    "use",
    "ext",
    "key_ops",
  ]);
  for (const key of document.keys) {
    if (
      !key || typeof key !== "object" ||
      ("key_ops" in key &&
        (!Array.isArray(key.key_ops) ||
          key.key_ops.some((op: unknown) => op !== "verify"))) ||
      Object.keys(key).some((k) => !publicFields.has(k))
    ) {
      throw new Error("Unexpected member in published signing key");
    }
  }
  const { keys } = oauthPublicJwks(JSON.stringify(document));
  await Promise.all(keys.map(importEs256PublicKey));
  return JSON.stringify(
    keys.sort((a, b) => (a.kid ?? "").localeCompare(b.kid ?? "")),
  );
}
