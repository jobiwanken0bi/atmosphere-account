import { generateEs256KeyPair, signEs256 } from "./jose.ts";
import {
  oauthJwksResponse,
  oauthPublicJwks,
  oauthSelectionPublicKey,
} from "./oauth-public-jwks.ts";
import { signingKeysFingerprint } from "../scripts/smoke-signing-keys.ts";

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

const issuer = "https://login.example";
async function fixture(kid: string) {
  const pair = await generateEs256KeyPair();
  const now = Math.floor(Date.now() / 1000);
  const token = await signEs256({
    privateKey: pair.privateKey,
    header: { typ: "atmosphere-login+jwt", kid },
    payload: {
      iss: issuer,
      aud: "https://app.example/client.json",
      sub: "did:plc:example",
      handle: "account.example",
      app_name: "Example",
      return_uri: "https://app.example/callback",
      state: "test-state",
      iat: now,
      exp: now + 120,
      jti: crypto.randomUUID(),
    },
  });
  return { token, key: { ...pair.publicJwk, kid, alg: "ES256", use: "sig" } };
}

Deno.test("both discovery routes and the hosted verifier support the two-key overlap", async () => {
  const [old, next] = await Promise.all([fixture("old"), fixture("next")]);
  const overlap = JSON.stringify({ keys: [old.key, next.key] });
  const original = Deno.env.get("OAUTH_PUBLIC_JWK");
  Deno.env.set("OAUTH_PUBLIC_JWK", overlap);
  try {
    const [
      { handler: oauth },
      { handler: login },
      { verifyLoginSelectionTokenDetailed },
    ] = await Promise.all([
      import("../routes/oauth/jwks.json.ts"),
      import("../routes/login/jwks.json.ts"),
      import("./atmosphere-login.ts"),
    ]);
    for (const route of [oauth, login]) {
      const response = route.GET();
      assert(response.ok, "expected working discovery");
      const published = await response.json();
      assert(published.keys.length === 2, "expected both public keys");
      assert(
        await signingKeysFingerprint(published) ===
          await signingKeysFingerprint(JSON.parse(overlap)),
        "discovery keys differ",
      );
    }
    const used = new Set<string>();
    const expected = {
      expectedIssuer: issuer,
      expectedState: "test-state",
      replayStore: {
        has: (jti: string) => used.has(jti),
        add: (jti: string) => {
          used.add(jti);
        },
      },
    };
    for (const { token } of [old, next]) {
      const verified = await verifyLoginSelectionTokenDetailed(token, expected);
      assert(verified.ok, "either advertised signer must verify");
      const duplicate = await verifyLoginSelectionTokenDetailed(
        token,
        expected,
      );
      assert(
        !duplicate.ok && duplicate.error === "replayed token",
        "replay protection must survive rotation",
      );
    }
    const retired = oauthPublicJwks(JSON.stringify(next.key)).keys;
    assert(
      !oauthSelectionPublicKey(retired, old.token),
      "retired key should not be selected",
    );
    assert(
      oauthSelectionPublicKey(retired, next.token)?.kid === "next",
      "replacement should still verify",
    );
  } finally {
    if (original === undefined) Deno.env.delete("OAUTH_PUBLIC_JWK");
    else Deno.env.set("OAUTH_PUBLIC_JWK", original);
  }
});

Deno.test("discovery preserves single keys, omits private fields and rejects ambiguous key sets", async () => {
  const { key, token } = await fixture("one");
  const named = oauthPublicJwks(JSON.stringify(key)).keys;
  assert(
    named.length === 1 && oauthSelectionPublicKey(named, token)?.kid === "one",
    "legacy named JWK",
  );
  const unnamed = { ...key, kid: undefined };
  const legacy = oauthPublicJwks(JSON.stringify(unnamed)).keys;
  assert(
    oauthSelectionPublicKey(legacy, token) === legacy[0],
    "legacy unnamed JWK",
  );
  const withPrivateField = { ...key, d: "test-only-redaction-marker" };
  const two = { keys: [key, { ...withPrivateField, kid: "two" }] };
  const response = oauthJwksResponse(JSON.stringify(two));
  assert(
    response.headers.get("cache-control")?.includes("s-maxage=300"),
    "cache policy",
  );
  assert(
    !(await response.text()).includes("test-only-redaction-marker"),
    "private field must be omitted",
  );
  const empty = await oauthJwksResponse(undefined).json();
  assert(
    empty.keys.length === 0,
    "missing config keeps its existing empty response",
  );
  for (
    const config of [{ keys: [] }, { keys: [key, key] }, { keys: [unnamed] }, {
      keys: [key, {}],
    }]
  ) {
    const response = oauthJwksResponse(JSON.stringify(config));
    assert(response.status === 500, "invalid key set must fail closed");
  }
  let smokeRejected = false;
  try {
    await signingKeysFingerprint(two);
  } catch {
    smokeRejected = true;
  }
  assert(
    smokeRejected,
    "smoke must check the second key for unexpected fields",
  );
});
