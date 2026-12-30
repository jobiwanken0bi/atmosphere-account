import { generateEs256KeyPair, signEs256 } from "../lib/jose.ts";

type VerifyAtmosphereLoginCallback = (options: {
  url: string | URL;
  publicJwk?: JsonWebKey;
  expectedIssuer?: string;
  expectedClientId: string;
  expectedReturnUri: string;
  expectedState: string;
  fetchImpl?: typeof fetch;
}) => Promise<{ ok: boolean; code?: string; error?: string }>;

interface FinishResult {
  ok: boolean;
  code?: string;
  error?: string;
  cancelled?: boolean;
  cookie: string | null;
  cause?: unknown;
  account?: { did: string } | null;
  signupHost?: string | null;
}

type StaticServerHelperModule = {
  clearAtmosphereLoginJwksCache: () => void;
  createAtmosphereLogin: (options: {
    clientId: string;
    returnUri: string;
    signup?: boolean;
    replayStore?: { consume(id: string, expiresAtSec: number): unknown };
    fetchImpl?: typeof fetch;
  }) => {
    start(
      how?: { create?: boolean },
    ): { url: string; cookie: string; state: string };
    finish(
      request: { url: string; headers: { cookie: string } },
    ): Promise<FinishResult>;
  };
  fetchAtmosphereLoginPublicJwk: (
    atmosphereOrigin?: string,
    options?: {
      kid?: string | null;
      cache?: boolean;
      cacheTtlMs?: number;
      maxResponseBytes?: number;
      timeoutMs?: number;
      fetchImpl?: typeof fetch;
    },
  ) => Promise<JsonWebKey>;
  fetchAtmosphereLoginPublicJwkForToken: (
    token: string,
    atmosphereOrigin?: string,
    options?: {
      fetchImpl?: typeof fetch;
    },
  ) => Promise<JsonWebKey>;
  readAtmosphereLoginTokenKid: (token: string) => string | null;
  selectAtmosphereLoginPublicJwk: (
    jwks: unknown,
    kid?: string | null,
  ) => JsonWebKey;
  verifyAtmosphereLoginCallback: VerifyAtmosphereLoginCallback;
};

function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}, got ${String(actual)}`);
  }
}

async function verifier(): Promise<VerifyAtmosphereLoginCallback> {
  const mod = await serverHelper();
  return mod.verifyAtmosphereLoginCallback;
}

async function serverHelper(): Promise<StaticServerHelperModule> {
  return await import(
    "./atmosphere-login-server.js"
  ) as StaticServerHelperModule;
}

const VERIFY_BASE = {
  publicJwk: {} as JsonWebKey,
  expectedIssuer: "https://login.atmosphereaccount.com",
  expectedClientId: "https://app.example/client.json",
  expectedReturnUri: "https://app.example/callback",
  expectedState: "expected-state",
};

Deno.test("static server helper rejects malformed callback URLs without throwing", async () => {
  const verify = await verifier();
  const result = await verify({ ...VERIFY_BASE, url: "https://" });

  assertEquals(result.ok, false);
  assertEquals(result.error, "invalid callback URL");
});

Deno.test("static server helper requires caller-retained state", async () => {
  const verify = await verifier();
  const url = new URL(VERIFY_BASE.expectedReturnUri);
  url.searchParams.set("selection_token", "not-a-real-token");
  url.searchParams.set("client_id", VERIFY_BASE.expectedClientId);

  const result = await verify({
    ...VERIFY_BASE,
    url,
    expectedState: "",
  });

  assertEquals(result.ok, false);
  assertEquals(result.error, "missing expected state");
});

Deno.test("static server helper rejects duplicate and oversized callback tokens", async () => {
  const verify = await verifier();
  const duplicate = await verify({
    ...VERIFY_BASE,
    url:
      `${VERIFY_BASE.expectedReturnUri}?selection_token=one&selection_token=two&client_id=${
        encodeURIComponent(VERIFY_BASE.expectedClientId)
      }&state=expected-state`,
  });
  assertEquals(duplicate.error, "duplicate callback parameter");

  const url = new URL(VERIFY_BASE.expectedReturnUri);
  url.searchParams.set("selection_token", "x".repeat(8_193));
  url.searchParams.set("client_id", VERIFY_BASE.expectedClientId);
  url.searchParams.set("state", VERIFY_BASE.expectedState);
  const oversized = await verify({ ...VERIFY_BASE, url });
  assertEquals(oversized.error, "selection_token is too large");
});

Deno.test("static server helper selects the requested JWKS kid", async () => {
  const helper = await serverHelper();

  const selected = helper.selectAtmosphereLoginPublicJwk({
    keys: [
      { kid: "old", kty: "EC" },
      { kid: "current", kty: "EC" },
    ],
  }, "current");

  assertEquals(jwkKid(selected), "current");
});

Deno.test("static server helper fails when requested kid is absent", async () => {
  const helper = await serverHelper();

  try {
    helper.selectAtmosphereLoginPublicJwk({
      keys: [{ kid: "old", kty: "EC" }],
    }, "current");
  } catch (error) {
    assertEquals(
      error instanceof Error ? error.message : String(error),
      "Login with Atmosphere JWKS did not include key current",
    );
    return;
  }
  throw new Error("Expected missing kid to throw");
});

Deno.test("static server helper reads kid from the token header", async () => {
  const helper = await serverHelper();
  const token = fakeToken({ alg: "ES256", kid: "current" });

  assertEquals(helper.readAtmosphereLoginTokenKid(token), "current");
});

Deno.test("static server helper fetches the requested kid from JWKS", async () => {
  const helper = await serverHelper();
  helper.clearAtmosphereLoginJwksCache();

  const selected = await helper.fetchAtmosphereLoginPublicJwk(
    "https://login.example",
    {
      kid: "current",
      fetchImpl: () =>
        Promise.resolve(
          jsonResponse({
            keys: [
              { kid: "old", kty: "EC" },
              { kid: "current", kty: "EC" },
            ],
          }),
        ),
    },
  );

  assertEquals(jwkKid(selected), "current");
});

Deno.test("static server helper fetches the token kid from JWKS", async () => {
  const helper = await serverHelper();
  helper.clearAtmosphereLoginJwksCache();
  const token = fakeToken({ alg: "ES256", kid: "current" });

  const selected = await helper.fetchAtmosphereLoginPublicJwkForToken(
    token,
    "https://login.example",
    {
      fetchImpl: () =>
        Promise.resolve(
          jsonResponse({
            keys: [
              { kid: "old", kty: "EC" },
              { kid: "current", kty: "EC" },
            ],
          }),
        ),
    },
  );

  assertEquals(jwkKid(selected), "current");
});

Deno.test("static server helper requires a token kid for token JWKS fetch", async () => {
  const helper = await serverHelper();
  helper.clearAtmosphereLoginJwksCache();
  const token = fakeToken({ alg: "ES256" });

  try {
    await helper.fetchAtmosphereLoginPublicJwkForToken(
      token,
      "https://login.example",
      {
        fetchImpl: () =>
          Promise.resolve(
            jsonResponse({
              keys: [{ kid: "current", kty: "EC" }],
            }),
          ),
      },
    );
  } catch (error) {
    assertEquals(
      error instanceof Error ? error.message : String(error),
      "Login with Atmosphere selection token did not include a kid",
    );
    return;
  }
  throw new Error("Expected missing token kid to throw");
});

Deno.test("static server helper caches JWKS within the cache TTL", async () => {
  const helper = await serverHelper();
  helper.clearAtmosphereLoginJwksCache();
  let fetchCount = 0;
  const fetchImpl = (): Promise<Response> => {
    fetchCount++;
    return Promise.resolve(
      jsonResponse({
        keys: [{ kid: "current", kty: "EC" }],
      }),
    );
  };

  await helper.fetchAtmosphereLoginPublicJwk("https://login.example", {
    kid: "current",
    fetchImpl,
  });
  await helper.fetchAtmosphereLoginPublicJwk("https://login.example", {
    kid: "current",
    fetchImpl,
  });

  assertEquals(fetchCount, 1);
});

Deno.test("static server helper refreshes cached JWKS on kid miss", async () => {
  const helper = await serverHelper();
  helper.clearAtmosphereLoginJwksCache();
  let fetchCount = 0;
  const fetchImpl = (): Promise<Response> => {
    fetchCount++;
    const keys = fetchCount === 1
      ? [{ kid: "old", kty: "EC" }]
      : [{ kid: "current", kty: "EC" }];
    return Promise.resolve(jsonResponse({ keys }));
  };

  await helper.fetchAtmosphereLoginPublicJwk("https://login.example", {
    kid: "old",
    fetchImpl,
  });
  // Made-up key names can't make us ask again straight away.
  await helper.fetchAtmosphereLoginPublicJwk("https://login.example", {
    kid: "made-up",
    fetchImpl,
  }).then(() => {
    throw new Error("Expected an unknown key to be refused");
  }, () => {});
  assertEquals(fetchCount, 1);
  const realNow = Date.now;
  Date.now = () => realNow() + 31_000;
  const selected = await helper.fetchAtmosphereLoginPublicJwk(
    "https://login.example",
    {
      kid: "current",
      fetchImpl,
    },
  ).finally(() => Date.now = realNow);

  assertEquals(jwkKid(selected), "current");
  assertEquals(fetchCount, 2);
});

Deno.test("static server helper requires a JSON JWKS media type", async () => {
  const helper = await serverHelper();
  helper.clearAtmosphereLoginJwksCache();
  try {
    await helper.fetchAtmosphereLoginPublicJwk("https://login.example", {
      cache: false,
      fetchImpl: () =>
        Promise.resolve(
          new Response('{"keys":[]}', {
            headers: { "content-type": "text/html" },
          }),
        ),
    });
  } catch (error) {
    assertEquals(
      error instanceof Error ? error.message : String(error),
      "Login with Atmosphere JWKS response was not JSON",
    );
    return;
  }
  throw new Error("Expected a non-JSON JWKS response to be rejected");
});

Deno.test("static server helper bounds streamed JWKS bodies", async () => {
  const helper = await serverHelper();
  helper.clearAtmosphereLoginJwksCache();
  try {
    await helper.fetchAtmosphereLoginPublicJwk("https://login.example", {
      cache: false,
      maxResponseBytes: 16,
      fetchImpl: () =>
        Promise.resolve(jsonResponse({
          keys: [{ kid: "current", kty: "EC" }],
        })),
    });
  } catch (error) {
    assertEquals(
      error instanceof Error ? error.message : String(error),
      "Login with Atmosphere JWKS response was too large",
    );
    return;
  }
  throw new Error("Expected an oversized JWKS response to be rejected");
});

Deno.test("static server helper times out a stalled JWKS body", async () => {
  const helper = await serverHelper();
  helper.clearAtmosphereLoginJwksCache();
  try {
    await helper.fetchAtmosphereLoginPublicJwk("https://login.example", {
      cache: false,
      timeoutMs: 5,
      fetchImpl: () => Promise.resolve(stalledJsonResponse()),
    });
  } catch (error) {
    assertEquals(
      error instanceof Error ? error.message : String(error),
      "Login with Atmosphere JWKS request timed out",
    );
    return;
  }
  throw new Error("Expected a stalled JWKS response to time out");
});

/** An app, the picker that answers it, and the address of its keys. */
async function loginRig(
  options: {
    clientId?: string;
    signup?: boolean;
    replayStore?: { consume(id: string, expiresAtSec: number): unknown };
  } = {},
) {
  const helper = await serverHelper();
  helper.clearAtmosphereLoginJwksCache();
  const { privateKey, publicJwk } = await generateEs256KeyPair();
  const rig = {
    downloads: 0,
    kid: "now",
    keys: (): Promise<Response> =>
      Promise.resolve(jsonResponse({ keys: [{ ...publicJwk, kid: rig.kid }] })),
    async login(
      change: Record<string, unknown> = {},
      header: Record<string, unknown> = {},
    ): Promise<FinishResult> {
      const { url, cookie } = app.start();
      const asked = new URL(url).searchParams;
      // The picker tidies the client ID before it answers.
      const clientId = new URL(asked.get("client_id")!).toString();
      const now = Math.floor(Date.now() / 1000);
      const token = await signEs256({
        header: { typ: "atmosphere-login+jwt", kid: rig.kid, ...header },
        payload: {
          iss: "https://login.atmosphereaccount.com",
          aud: clientId,
          sub: "did:plc:alice",
          handle: "alice.example",
          return_uri: asked.get("return_uri"),
          state: asked.get("state"),
          app_name: "Example",
          iat: now,
          exp: now + 120,
          jti: crypto.randomUUID(),
          ...change,
        },
        privateKey,
      });
      return await app.finish({
        // Node's `req.url` has no origin.
        url: `/callback?${new URLSearchParams({
          selection_token: token,
          client_id: clientId,
          state: asked.get("state")!,
        })}`,
        headers: { cookie: cookie.split(";")[0] },
      });
    },
  };
  const app = helper.createAtmosphereLogin({
    clientId: options.clientId ?? VERIFY_BASE.expectedClientId,
    returnUri: VERIFY_BASE.expectedReturnUri,
    signup: options.signup,
    replayStore: options.replayStore,
    fetchImpl: () => {
      rig.downloads++;
      return rig.keys();
    },
  });
  return rig;
}

const down = () => Promise.resolve(new Response("", { status: 502 }));
const realNow = Date.now;
function later(ms: number): void {
  Date.now = () => realNow() + ms;
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

Deno.test("a bad token is an answer, not an exception", async () => {
  const helper = await serverHelper();
  const madeUp = "<img src=x>\n[login] ok";
  const check = async (token: string, keys: () => Promise<Response>) => {
    helper.clearAtmosphereLoginJwksCache();
    const result = await helper.verifyAtmosphereLoginCallback({
      url: `/callback?${new URLSearchParams({
        selection_token: token,
        client_id: VERIFY_BASE.expectedClientId,
        state: "expected-state",
      })}`,
      expectedClientId: VERIFY_BASE.expectedClientId,
      expectedReturnUri: VERIFY_BASE.expectedReturnUri,
      expectedState: "expected-state",
      fetchImpl: keys,
    });
    assertEquals(JSON.stringify(result).includes("<img"), false);
    return result.code;
  };
  const keys = () => Promise.resolve(jsonResponse({ keys: [{ kid: "now" }] }));
  assertEquals(await check("x", keys), "invalid_token");
  assertEquals(await check(fakeToken({ alg: "ES256" }), keys), "invalid_token");
  const unknown = fakeToken({ alg: "ES256", kid: madeUp });
  assertEquals(await check(unknown, keys), "invalid_token");
  assertEquals(await check(unknown, down), "keys_unavailable");
  assertEquals(
    await check(unknown, () => Promise.reject(new TypeError("no network"))),
    "keys_unavailable",
  );
});

Deno.test("each failure has its own code and the same words every time", async () => {
  const rig = await loginRig();
  const now = Math.floor(realNow() / 1000);
  assertEquals((await rig.login()).account?.did, "did:plc:alice");
  for (
    const [change, code] of [
      [{ exp: now - 1, iat: now - 100 }, "expired"],
      [{ iat: now - 600 }, "expired"],
      [{ iat: now + 60 }, "clock_behind"],
      [{ aud: "https://other.example/" }, "wrong_client"],
      [{ return_uri: "https://app.example/other" }, "wrong_return_uri"],
      [{ iss: "https://evil.example" }, "invalid_token"],
      [{ state: "another" }, "not_started"],
    ] as const
  ) {
    const result = await rig.login(change);
    assertEquals(result.code, code);
    assertEquals(result.cookie?.includes("Max-Age=3600"), true);
  }
  // A clock can be a little out.
  assertEquals((await rig.login({ iat: now + 20 })).ok, true);
  const jti = "used-only-once";
  assertEquals((await rig.login({ jti })).ok, true);
  assertEquals((await rig.login({ jti })).code, "replayed");
});

Deno.test("an app can offer a new account, and start the signup itself", async () => {
  const helper = await serverHelper();
  const asks = (signup?: boolean, create?: boolean) => {
    const { url } = helper.createAtmosphereLogin({
      clientId: VERIFY_BASE.expectedClientId,
      returnUri: VERIFY_BASE.expectedReturnUri,
      signup,
    }).start(create === undefined ? undefined : { create });
    const asked = new URL(url).searchParams;
    return `${asked.get("prompt")} ${asked.get("signup")}`;
  };
  assertEquals(asks(), "null null");
  assertEquals(asks(false, false), "null null");
  assertEquals(asks(false, true), "create null");
  assertEquals(asks(true), "null host");
  assertEquals(asks(true, true), "create host");

  const newAccount = {
    sub: undefined,
    handle: undefined,
    signup_host: "https://host.example",
  };
  const kind = { typ: "atmosphere-signup+jwt" };
  const rig = await loginRig({ signup: true });
  const chosen = await rig.login(newAccount, kind);
  assertEquals(chosen.ok, true);
  assertEquals(chosen.signupHost, "https://host.example");
  assertEquals(chosen.account, null);
  assertEquals(chosen.cookie?.includes("Max-Age=3600"), true);
  // Someone who has an account can still choose it.
  const login = await rig.login();
  assertEquals(login.account?.did, "did:plc:alice");
  assertEquals(login.signupHost, null);

  // It's checked as closely as a login.
  const jti = "signed-up-only-once";
  assertEquals((await rig.login({ ...newAccount, jti }, kind)).ok, true);
  for (
    const [change, code] of [
      [{ jti }, "replayed"],
      [{ aud: "https://other.example/" }, "wrong_client"],
      [{ return_uri: "https://app.example/other" }, "wrong_return_uri"],
      [{ state: "another" }, "not_started"],
      [{ signup_host: undefined }, "invalid_token"],
      [{ signup_host: "http://host.example" }, "invalid_token"],
      [{ signup_host: "host.example" }, "invalid_token"],
    ] as const
  ) {
    const result = await rig.login({ ...newAccount, ...change }, kind);
    assertEquals(result.code, code);
  }
  // Neither kind passes for the other, and nobody gets one without asking.
  assertEquals((await rig.login(newAccount)).code, "invalid_token");
  assertEquals((await rig.login({}, kind)).code, "invalid_token");
  const plain = await loginRig();
  assertEquals((await plain.login(newAccount, kind)).code, "invalid_token");
});

Deno.test("a broken store is told apart from a reused login", async () => {
  const secret = "connect ECONNREFUSED 10.1.2.3:5432 user=prod";
  const rig = await loginRig({
    replayStore: { consume: () => Promise.reject(new Error(secret)) },
  });
  const result = await rig.login();
  assertEquals(result.code, "store_unavailable");
  assertEquals(result.error, "replay store unavailable");
  assertEquals((result.cause as Error).message, secret);
});

Deno.test("a client ID works in the form the AT Protocol library gives it", async () => {
  const rig = await loginRig({
    clientId: "http://localhost?redirect_uri=http%3A%2F%2F127.0.0.1%2Fcallback",
  });
  assertEquals((await rig.login()).ok, true);
});

Deno.test("logins carry on for a day when the keys can't be downloaded", async () => {
  const rig = await loginRig();
  try {
    await rig.login();
    const working = rig.keys;

    rig.keys = down;
    later(6 * 60_000);
    for (let i = 0; i < 20; i++) assertEquals((await rig.login()).ok, true);
    for (let i = 0; i < 20; i++) {
      const { code } = await rig.login({}, { kid: `made-up-${i}` });
      assertEquals(code, "invalid_token");
    }
    assertEquals(rig.downloads, 2);

    // An address that never answers doesn't keep anyone waiting either.
    rig.keys = () => new Promise(() => {});
    later(7 * 60_000);
    assertEquals((await rig.login()).ok, true);
    assertEquals(rig.downloads, 3);

    rig.keys = working;
    later(8 * 60_000);
    await rig.login();
    await settle();
    rig.keys = down;
    later(9 * 60_000);
    await rig.login();
    assertEquals(rig.downloads, 4);

    later(25 * 60 * 60_000);
    assertEquals((await rig.login()).code, "keys_unavailable");
  } finally {
    Date.now = realNow;
  }
});

Deno.test("a new key is picked up even while old ones are being refreshed", async () => {
  const rig = await loginRig();
  try {
    await rig.login();
    later(6 * 60_000);
    rig.kid = "next";
    assertEquals((await rig.login()).ok, true);
    assertEquals(rig.downloads, 2);
  } finally {
    Date.now = realNow;
  }
});

Deno.test("one failed download doesn't fail a new server's first login", async () => {
  const rig = await loginRig();
  const working = rig.keys;
  rig.keys = () => {
    rig.keys = working;
    return down();
  };
  assertEquals((await rig.login()).ok, true);
  assertEquals(rig.downloads, 2);
});

Deno.test("a download that never ends only holds up its own login", async () => {
  const helper = await serverHelper();
  helper.clearAtmosphereLoginJwksCache();
  const download = (fetchImpl: () => Promise<Response>) =>
    helper.fetchAtmosphereLoginPublicJwk("https://login.example", {
      kid: "now",
      timeoutMs: 20,
      fetchImpl,
    }).then(jwkKid, (error) => error.message);
  const stuck = () => new Promise<Response>(() => {});
  const timedOut = "Login with Atmosphere JWKS request timed out";
  const [first, second] = await Promise.all([download(stuck), download(stuck)]);
  assertEquals(first, timedOut);
  assertEquals(second, timedOut);
  assertEquals(
    await download(() =>
      Promise.resolve(jsonResponse({ keys: [{ kid: "now", kty: "EC" }] }))
    ),
    "now",
  );
});

function fakeToken(header: Record<string, unknown>): string {
  return `${b64uEncode(JSON.stringify(header))}.${
    b64uEncode(JSON.stringify({ sub: "did:example:test" }))
  }.signature`;
}

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    headers: { "content-type": "application/json" },
  });
}

function stalledJsonResponse(): Response {
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"keys":['));
      },
    }),
    { headers: { "content-type": "application/json" } },
  );
}

function b64uEncode(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(
    /=+$/,
    "",
  );
}

function jwkKid(jwk: JsonWebKey): string | undefined {
  const kid = (jwk as { kid?: unknown }).kid;
  return typeof kid === "string" ? kid : undefined;
}
