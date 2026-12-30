import {
  type AtmosphereSelectionClaims,
  verifyAtmosphereSelectionToken,
} from "./atmosphere-login-sdk.ts";
import {
  buildExampleAppSessionCookie,
  buildExampleLoginState,
  buildExampleOAuthStartPath,
  exampleAtmosphereLoginCallbackUri,
  exampleAtmosphereLoginClientId,
  exampleAtmosphereLoginVerifiedReturnUri,
  exampleAtprotoOAuthCallbackUri,
  exampleAtprotoOAuthClientId,
  isExampleLocalDevSelection,
  readExampleAppSession,
  readExampleLoginState,
} from "./example-atproto-oauth.ts";
import { generateEs256KeyPair, signEs256 } from "./jose.ts";
import { withEnv } from "./test-env.ts";

function assert(
  condition: unknown,
  message = "Assertion failed",
): asserts condition {
  if (!condition) throw new Error(message);
}

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`Expected ${e}, got ${a}`);
}

Deno.test("example handoff verifies selection and builds app OAuth start URL", async () => {
  const origin = "http://127.0.0.1:5174";
  const { privateKey, publicJwk } = await generateEs256KeyPair();
  const claims: AtmosphereSelectionClaims = {
    iss: origin,
    aud: new URL(
      "/examples/atmosphere-login/client-metadata.json",
      origin,
    ).toString(),
    sub: "did:plc:user",
    handle: "user.example",
    pds_url: "https://bsky.social",
    return_uri: new URL("/examples/atmosphere-login/callback", origin)
      .toString(),
    state: "state-123",
    app_name: "Login with Atmosphere reference app",
    iat: 1_000,
    exp: 1_120,
    jti: "selection-123",
  };
  const token = await signEs256({
    header: { typ: "atmosphere-login+jwt", kid: "test" },
    payload: claims as unknown as Record<string, unknown>,
    privateKey,
  });

  const verified = await verifyAtmosphereSelectionToken({
    token,
    publicJwk,
    expectedIssuer: origin,
    expectedAudience: claims.aud,
    expectedState: claims.state,
    expectedReturnUri: claims.return_uri,
    nowSec: 1_010,
  });

  assert(verified.ok, verified.ok ? undefined : verified.error);
  assertEquals(
    buildExampleOAuthStartPath({
      handle: verified.claims.handle,
      did: verified.claims.sub,
    }),
    "/examples/atmosphere-login/oauth/start?handle=user.example&did=did%3Aplc%3Auser",
  );
});

Deno.test("example Atmosphere Login helpers name its client and callback", () => {
  const origin = "https://app.example";
  assertEquals(
    exampleAtmosphereLoginClientId(origin),
    "https://app.example/examples/atmosphere-login/client-metadata.json",
  );
  assertEquals(
    exampleAtmosphereLoginCallbackUri(origin),
    "https://app.example/examples/atmosphere-login/callback",
  );
});

Deno.test("example callback return URI preserves fixed params and removes callback params", () => {
  const url = new URL(
    "https://app.example/examples/atmosphere-login/callback?tenant=one&selection_token=token&client_id=client&state=abc&handle=user.example&signup_host=https%3A%2F%2Fpds.example&inspect=1#ignored",
  );
  assertEquals(
    exampleAtmosphereLoginVerifiedReturnUri(url),
    "https://app.example/examples/atmosphere-login/callback?tenant=one",
  );
});

Deno.test("example OAuth metadata helpers use the example app routes", () => {
  const origin = "https://app.example";
  assertEquals(
    exampleAtprotoOAuthClientId(origin),
    "https://app.example/examples/atmosphere-login/oauth/client-metadata.json",
  );
  assertEquals(
    exampleAtprotoOAuthCallbackUri(origin),
    "https://app.example/examples/atmosphere-login/oauth/callback",
  );
});

Deno.test("example OAuth recognizes local dev-only fake selections", () => {
  assert(isExampleLocalDevSelection({
    handle: "local-host-abc.test",
    did: "did:plc:aalocalabc",
    dev: true,
  }));
  assert(isExampleLocalDevSelection({
    handle: "real.example.com",
    did: "did:plc:aalocalabc",
    dev: true,
  }));
  assert(
    !isExampleLocalDevSelection({
      handle: "user.example.com",
      did: "did:plc:user",
      dev: true,
    }),
  );
  assert(
    !isExampleLocalDevSelection({
      handle: "local-host-abc.test",
      did: "did:plc:aalocalabc",
      dev: false,
    }),
  );
});

Deno.test("example app session cookie is separate and readable", async () => {
  const cookie = await buildExampleAppSessionCookie({
    did: "did:plc:user",
    handle: "user.example",
    pdsUrl: "https://bsky.social",
    oauthMode: "dev_simulated",
  });
  const cookiePair = cookie.split(";")[0];
  const session = await readExampleAppSession(
    new Request("https://app.example/examples/atmosphere-login/app", {
      headers: { cookie: cookiePair },
    }),
  );

  assert(session, "expected example app session");
  assertEquals(session.did, "did:plc:user");
  assertEquals(session.handle, "user.example");
  assertEquals(session.pdsUrl, "https://bsky.social");
  assertEquals(session.oauthMode, "dev_simulated");
});

Deno.test("example relying app retains state in a host-only signed cookie", async () => {
  const created = await buildExampleLoginState();
  const cookiePair = created.cookie.split(";")[0];
  const request = new Request(
    `https://app.example/examples/atmosphere-login/callback?state=${created.state}`,
    { headers: { cookie: cookiePair } },
  );
  assertEquals(
    await readExampleLoginState(request, created.state),
    created.state,
  );
  assertEquals(
    await readExampleLoginState(request, "x".repeat(32)),
    null,
  );
});

Deno.test("example cookies outlive the secret that signed them", async () => {
  await withEnv({ SESSION_SECRET: "old" }, async () => {
    const login = await buildExampleLoginState();
    const session = await buildExampleAppSessionCookie({
      did: "did:plc:example",
      handle: "alice.example",
      pdsUrl: "https://pds.example",
    });
    const request = new Request("https://atmosphereaccount.com", {
      headers: {
        cookie: [login.cookie, session].map((one) => one.split(";")[0])
          .join("; "),
      },
    });
    Deno.env.set("SESSION_SECRET", "new");
    assertEquals(await readExampleLoginState(request, login.state), null);
    assertEquals(await readExampleAppSession(request), null);
    await withEnv({ SESSION_SECRET_PREVIOUS: "old" }, async () => {
      assertEquals(
        await readExampleLoginState(request, login.state),
        login.state,
      );
      assertEquals(
        (await readExampleAppSession(request))?.did,
        "did:plc:example",
      );
    });
  });
});
