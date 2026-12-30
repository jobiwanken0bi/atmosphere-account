import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import {
  b64uDecode,
  generateEs256KeyPair,
  randomB64u,
  sha256B64u,
  verifyEs256,
} from "./jose.ts";

const HOST = "https://pds.example";
const SITE = "https://site.example";
const ACCOUNT = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa";

// The signing key is read once, when the module loads.
const siteKey = await generateEs256KeyPair();
const oldSiteKey = await generateEs256KeyPair();
const env: Record<string, string> = {
  OAUTH_PRIVATE_JWK: JSON.stringify(siteKey.privateJwk),
  OAUTH_KID: "site-key",
  OAUTH_PREVIOUS_PRIVATE_JWK: JSON.stringify(oldSiteKey.privateJwk),
  OAUTH_PREVIOUS_KID: "old-key",
  ATMOSPHERE_DB_BACKEND: "turso",
  TURSO_DATABASE_URL: "file::memory:",
};
const before = new Map(
  Object.keys(env).map((name) => [name, Deno.env.get(name)]),
);
for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
const oauth = await import("./oauth.ts");
const { createSession, destroySession, buildSessionCookie, peekSessionUser } =
  await import("./session.ts");
const { completeExampleAtprotoOAuthCallback, startExampleAtprotoOAuth } =
  await import("./example-atproto-oauth.ts");
const { migrate, withDb } = await import("./db.ts");
const { signInProblem } = await import("./oauth-failure.ts");
const { handler: loginRoute } = await import("../routes/oauth/login.ts");
const { handler: callbackRoute } = await import("../routes/oauth/callback.ts");
const { handler: exampleStart } = await import(
  "../routes/examples/atmosphere-login/oauth/start.ts"
);
const { getBskyProfile } = await import("./pds.ts");

interface Login {
  client: string;
  /** Which of the app's keys it was made with. */
  kid: string;
  key: string;
  refresh: string;
}

/**
 * Lists connected apps the way a real host does: one login for every code it
 * swaps, ended only by the app it belongs to, with that login's own key.
 */
function pretendHost() {
  const logins: Login[] = [];
  const state = {
    down: false,
    account: ACCOUNT,
    asked: 0,
    pars: 0,
    codes: 0,
    nonce: "first",
    grant: null as string | null,
    profile: null as Record<string, unknown> | null,
    onRefresh: null as null | (() => Promise<void>),
    /** Something other than a yes for every renewal. */
    refuse: null as null | (() => Promise<Response>),
  };
  const answer = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "dpop-nonce": state.nonce } });
  const read = (part: string) =>
    JSON.parse(new TextDecoder().decode(b64uDecode(part)));

  /** Who is asking, once both signatures check out. */
  async function caller(url: string, init: RequestInit, form: URLSearchParams) {
    const proof = new Headers(init.headers).get("dpop") ?? "";
    const { jwk } = read(proof.split(".")[0]);
    const claims = read(proof.split(".")[1]);
    assert(await verifyEs256(proof, jwk), "bad DPoP proof");
    assertEquals([claims.htm, claims.htu], ["POST", url]);
    if (claims.nonce !== state.nonce) return null;
    const client = form.get("client_id")!;
    const signed = form.get("client_assertion") ?? "";
    const { kid } = read(signed.split(".")[0]);
    const signer = kid === "old-key" ? oldSiteKey : siteKey;
    assert(await verifyEs256(signed, signer.publicJwk), "bad client");
    const who = read(signed.split(".")[1]);
    assertEquals([who.iss, who.aud], [client, HOST]);
    return {
      client,
      kid,
      key: await sha256B64u(JSON.stringify([jwk.x, jwk.y])),
    };
  }

  async function fetch(input: string | URL | Request, init: RequestInit = {}) {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith("https://plc.directory/")) {
      return Response.json({
        id: ACCOUNT,
        alsoKnownAs: [],
        service: [{
          id: "#atproto_pds",
          type: "AtprotoPersonalDataServer",
          serviceEndpoint: HOST,
        }],
      });
    }
    if (url === `${HOST}/.well-known/oauth-protected-resource`) {
      return Response.json({ resource: HOST, authorization_servers: [HOST] });
    }
    if (url === `${HOST}/.well-known/oauth-authorization-server`) {
      return Response.json({
        issuer: HOST,
        authorization_endpoint: `${HOST}/oauth/authorize`,
        token_endpoint: `${HOST}/oauth/token`,
        pushed_authorization_request_endpoint: `${HOST}/oauth/par`,
        revocation_endpoint: `${HOST}/oauth/revoke`,
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none", "private_key_jwt"],
        token_endpoint_auth_signing_alg_values_supported: ["ES256"],
        scopes_supported: ["atproto"],
        dpop_signing_alg_values_supported: ["ES256"],
        authorization_response_iss_parameter_supported: true,
        require_pushed_authorization_requests: true,
        client_id_metadata_document_supported: true,
      });
    }
    if (
      state.profile && url.startsWith(`${HOST}/xrpc/com.atproto.repo.getRecord`)
    ) return answer({ uri: "at://profile", cid: "c", value: state.profile });
    if (url.startsWith(`${HOST}/xrpc/`)) return answer({}, 404);
    const form = new URLSearchParams(String(init.body ?? ""));
    if (url === `${HOST}/oauth/par`) state.pars++;
    if (form.get("grant_type") === "authorization_code") state.codes++;
    if (url === `${HOST}/oauth/revoke`) {
      state.asked++;
      if (state.down) return answer({}, 503);
    }
    const from = await caller(url, init, form);
    if (!from) return answer({ error: "use_dpop_nonce" }, 400);
    if (url === `${HOST}/oauth/par`) {
      state.grant = form.get("scope");
      return answer({ request_uri: "urn:request", expires_in: 60 }, 201);
    }
    const mine = (login: Login) =>
      login.client === from.client && login.kid === from.kid &&
      login.key === from.key;
    if (url === `${HOST}/oauth/token`) {
      const refresh = randomB64u(16);
      if (form.get("grant_type") === "refresh_token") {
        if (state.refuse) return await state.refuse();
        const login = logins.find((one) =>
          mine(one) && one.refresh === form.get("refresh_token")
        );
        if (!login) return answer({ error: "invalid_grant" }, 400);
        login.refresh = refresh;
        await state.onRefresh?.();
      } else logins.push({ ...from, refresh });
      return answer({
        access_token: randomB64u(16),
        refresh_token: refresh,
        token_type: "DPoP",
        expires_in: 3600,
        scope: state.grant,
        sub: state.account,
      });
    }
    assertEquals(url, `${HOST}/oauth/revoke`);
    const found = logins.findIndex((login) =>
      mine(login) && login.refresh === form.get("token")
    );
    if (found >= 0) logins.splice(found, 1);
    return answer({});
  }

  return {
    fetch,
    state,
    logins,
    answer,
    connected: () => logins.map(({ client }) => client),
  };
}

const site = {
  clientId: `${SITE}/oauth/client-metadata.json`,
  redirectUri: `${SITE}/oauth/callback`,
};

/** Everything up to the point where the site would send its cookie. */
async function logIn(options: Parameters<typeof oauth.startLogin>[3] = {}) {
  const started = await oauth.startLogin(ACCOUNT, "/account", null, {
    ...site,
    ...options,
  });
  return await oauth.completeCallback(
    { state: started.state, code: "code", iss: HOST },
    site,
    started.browserBinding,
  );
}

async function withCookie(): Promise<Request> {
  const value = await createSession({ did: ACCOUNT, handle: "alice.example" });
  return new Request(SITE, {
    headers: { cookie: buildSessionCookie(value).split(";")[0] },
  });
}

/** Change the login we have stored, and leave it due for renewal. */
async function ageStoredLogin(change: { clientKid?: string } = {}) {
  const login = (await oauth.loadSession(ACCOUNT))!;
  Object.assign(login, { expiresAt: Date.now() - 1 }, change);
  const sealed = await oauth.sealSession(login);
  await withDb((c) =>
    c.execute({ sql: "UPDATE oauth_session SET value = ?", args: [sealed] })
  );
}

async function eventually(check: () => boolean, what: string) {
  for (let tries = 0; tries < 200; tries++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`never happened: ${what}`);
}

async function atPretendHost(
  run: (host: ReturnType<typeof pretendHost>) => Promise<void>,
) {
  const real = { fetch: globalThis.fetch, warn: console.warn };
  const host = pretendHost();
  globalThis.fetch = host.fetch as typeof fetch;
  console.warn = () => {};
  try {
    await migrate();
    await run(host);
    await eventually(() => !host.connected().length, "logins given back");
  } finally {
    globalThis.fetch = real.fetch;
    console.warn = real.warn;
  }
}

/** Note what reaches the database, or stop it with an error. */
async function watchingDb(
  each: (sql: string) => void,
  run: () => Promise<void>,
) {
  const db = await withDb((c) => Promise.resolve(c));
  const { execute } = db;
  db.execute = ((query: string | { sql: string }, args?: unknown[]) => {
    try {
      each(typeof query === "string" ? query : query.sql);
    } catch (error) {
      return Promise.reject(error);
    }
    return execute.call(db, query as string, args);
  }) as typeof execute;
  try {
    await run();
  } finally {
    db.execute = execute;
  }
}

const PICKER = `/login/select?${new URLSearchParams({
  client_id: "https://app.example/client.json",
  return_uri: "https://app.example/back",
  state: "opaque",
})}`;

type Route = { GET(ctx: { req: Request; url: URL }): Promise<Response> };
function visit(route: unknown, path: string, headers: HeadersInit = {}) {
  const url = new URL(path, "https://atmosphereaccount.com");
  return (route as Route).GET({
    url,
    req: new Request(url, {
      headers: {
        "user-agent": "Mozilla/5.0",
        "sec-fetch-site": "same-origin",
        ...headers,
      },
    }),
  });
}

const startFromPicker = () =>
  visit(
    loginRoute,
    `/oauth/login?${new URLSearchParams({
      handle: ACCOUNT,
      next: PICKER,
      continuation: "login_selection",
      action: "account",
      capability: "identity",
    })}`,
  );

/** The host sends them back, with the cookie they left with. */
function comeBack(started: Response) {
  const cookie = started.headers.getSetCookie()[0].split(";")[0];
  const state = cookie.split("=")[0].slice("atmo_oauth_".length);
  const back = new URLSearchParams({ state, code: "code", iss: HOST });
  return () => visit(callbackRoute, `/oauth/callback?${back}`, { cookie });
}

Deno.test("a second login at the same host asks it once and saves once", async () => {
  await atPretendHost(async (host) => {
    const start = () => oauth.startLogin(ACCOUNT, "/account", null, site);
    await start();
    host.state.pars = 0;
    let saves = 0;
    await watchingDb((sql) => {
      if (/(INSERT INTO|UPDATE) oauth_state/.test(sql)) saves++;
    }, async () => {
      await start();
    });
    assertEquals([host.state.pars, saves], [1, 1]);
    // An old one is still replaced.
    host.state.nonce = "changed";
    await start();
    assertEquals(host.state.pars, 3);
  });
});

Deno.test("coming back twice sends the code once, and both end up at the app", async () => {
  await atPretendHost(async (host) => {
    const back = comeBack(await startFromPicker());
    const ends = await Promise.all([back(), back()]);
    assertEquals(host.state.codes, 1);
    assertEquals(ends.map(({ status }) => status), [303, 303]);
    const [other, finished] = ends
      .map(({ headers }) => headers.get("location")!)
      .sort((a, b) => Number(a !== PICKER) - Number(b !== PICKER));
    assertEquals(other, PICKER);
    assert(finished.startsWith("/login/select?selection="));
    // A page reloaded later is no different.
    assertEquals((await back()).headers.get("location"), PICKER);
    assertEquals(host.state.codes, 1);
  });
});

Deno.test("whatever a host says about someone's profile, they can log in", async () => {
  await atPretendHost(async (host) => {
    const long = "x".repeat(500_000);
    const picture = { $type: "blob", mimeType: "image/png", size: 1 };
    for (
      const profile of [
        { avatar: { cid: "bafkrei", mimeType: "image/png" } },
        { avatar: "a string" },
        { avatar: { ...picture, ref: null } },
        { avatar: { ...picture, ref: { $link: long } } },
        { displayName: long, description: long },
      ]
    ) {
      host.state.profile = profile;
      const finished = await comeBack(await startFromPicker())();
      assert(
        finished.headers.get("location")?.startsWith(
          "/login/select?selection=",
        ),
        JSON.stringify(profile).slice(0, 80),
      );
      assert(finished.headers.getSetCookie().some((c) => c.length > 200));
      const kept = await getBskyProfile(HOST, ACCOUNT);
      assertEquals(kept?.avatar, undefined);
      assert(JSON.stringify(kept).length < 4_000);
    }
  });
});

Deno.test("the example app can't be used to flood a host", async () => {
  await atPretendHost(async (host) => {
    const start = async () =>
      (await visit(
        exampleStart,
        `/examples/atmosphere-login/oauth/start?did=${ACCOUNT}`,
        { "x-real-ip": "203.0.113.77" },
      )).status;
    const statuses = [];
    for (let i = 0; i < 12; i++) statuses.push(await start());
    assertEquals(statuses, [...Array(10).fill(303), 429, 429]);
    assert(host.state.pars <= 11);
  });
});

Deno.test("a host that refuses the code sends them back to the app", async () => {
  await atPretendHost(async (host) => {
    const back = comeBack(await startFromPicker());
    host.state.account = "did:plc:bbbbbbbbbbbbbbbbbbbbbbbb";
    assertEquals(
      (await back()).headers.get("location"),
      `${PICKER}&login_error=authorization_failed`,
    );
  });
});

Deno.test("our database being down is never the host's fault, and can be tried again", async () => {
  await atPretendHost(async (host) => {
    const back = comeBack(await startFromPicker());
    const down = () => {
      throw new Error("connect ECONNREFUSED 127.0.0.1:5432");
    };
    await watchingDb(down, async () => {
      for (const response of [await back(), await startFromPicker()]) {
        assertEquals(response.status, 503);
        assertEquals(response.headers.getSetCookie(), []);
        assert((await response.text()).includes("This is on our side."));
      }
    });
    assertEquals(host.state.codes, 0);
    const finished = await back();
    assertEquals(finished.status, 303);
    assert(
      finished.headers.get("location")!.startsWith("/login/select?selection="),
    );
  });
});

Deno.test("a host can't have us store as much as it likes", async () => {
  await atPretendHost(async (host) => {
    host.state.nonce = "n".repeat(40_000);
    const error = await assertRejects(
      () => oauth.startLogin(ACCOUNT, "/account", null, site),
      Error,
      "too much to save",
    );
    assertEquals(signInProblem(error), "host");
  });
});

Deno.test("a start gives up before the login screen does", async () => {
  await atPretendHost(async () => {
    const { timeout } = AbortSignal;
    AbortSignal.timeout = (ms) => timeout.call(AbortSignal, ms / 100);
    globalThis.fetch = () => new Promise(() => {});
    try {
      const started = performance.now();
      const error = await assertRejects(() =>
        oauth.startLogin(`did:plc:${"c".repeat(24)}`, "/account", null, site)
      );
      assertEquals(signInProblem(error), "host");
      assert(performance.now() - started < 1_000);
    } finally {
      AbortSignal.timeout = timeout;
    }
  });
});

Deno.test("a code never goes to a host that has moved inside our network", async () => {
  const load = (name: string) =>
    `await import(${JSON.stringify(new URL(name, import.meta.url).href)})`;
  // Only a live site checks this, and which kind it is gets settled on load.
  const code = `
    const { migrate, withDb } = ${load("./db.ts")};
    const { sealForStorage } = ${load("./secret-storage.ts")};
    const { generateEs256KeyPair, sha256B64u } = ${load("./jose.ts")};
    const { completeCallback } = ${load("./oauth.ts")};
    const host = "https://pds.example.com";
    const state = "s".repeat(32), browser = "b".repeat(43);
    const client = { clientId: "https://site.example/c", redirectUri: "https://site.example/r" };
    const { privateJwk, publicJwk } = await generateEs256KeyPair();
    await migrate();
    const flow = await sealForStorage("oauth_state:" + state, {
      state, did: "${ACCOUNT}", pdsUrl: host, pkceVerifier: "v",
      asMeta: { issuer: host, token_endpoint: host + "/oauth/token" },
      dpopPrivateJwk: privateJwk, dpopPublicJwk: publicJwk,
      oauthClientId: client.clientId, redirectUri: client.redirectUri,
      browserBindingHash: await sha256B64u(browser), returnTo: "/account",
    });
    await withDb((c) => c.execute({
      sql: "INSERT INTO oauth_state (key, value, expires_at) VALUES (?, ?, ?)",
      args: [state, flow, Date.now() + 60_000],
    }));
    const asked = [];
    Deno.resolveDns = async (name, type) => {
      asked.push(name);
      return type === "A" ? ["10.0.0.1"] : [];
    };
    globalThis.fetch = async (url) => { asked.push("fetched " + url); return new Response(); };
    const finish = () =>
      completeCallback({ state, code: "code", iss: host }, client, browser)
        .catch((error) => error.message);
    const moved = [await finish(), asked.splice(0)];
    Deno.resolveDns = () => Promise.reject(new Error("SERVFAIL"));
    const unknown = [await finish(), asked.splice(0)];
    // Neither used up the code, so it still works.
    Deno.resolveDns = async (name, type) => {
      asked.push(name);
      return type === "A" ? ["8.8.8.8"] : [];
    };
    await finish();
    console.log(JSON.stringify([moved, unknown, asked]));
  `;
  const { stdout, stderr } = await new Deno.Command(Deno.execPath(), {
    args: ["eval", "--cached-only", code],
    env: {
      ...env,
      DENO_ENV: "production",
      SESSION_SECRET: "x".repeat(32),
      FRESH_PUBLIC_SITE_URL: "https://site.example",
    },
  }).output();
  const said = new TextDecoder().decode(stdout).trim().split("\n").at(-1);
  assert(said, new TextDecoder().decode(stderr));
  const lookups = ["pds.example.com", "pds.example.com"];
  assertEquals(JSON.parse(said), [
    ["hostname resolves to a private or special-use address", lookups],
    ["DNS lookup failed", []],
    [...lookups, "fetched https://pds.example.com/oauth/token"],
  ]);
});

Deno.test("hosts hear when we no longer need a login", async (t) => {
  const realFetch = globalThis.fetch;
  const warn = console.warn;
  const warnings: string[] = [];
  const host = pretendHost();
  globalThis.fetch = host.fetch as typeof fetch;
  console.warn = (line: string) => warnings.push(line);
  try {
    await migrate();

    await t.step("on the last log out, and not before", async () => {
      await logIn();
      const phone = await withCookie();
      const laptop = await withCookie();
      assertEquals(host.connected(), [site.clientId]);
      await destroySession(phone);
      await new Promise((resolve) => setTimeout(resolve, 50));
      assertEquals(host.connected(), [site.clientId]);
      // Hosts change this every few minutes, so ours is usually out of date.
      host.state.nonce = "second";
      await destroySession(laptop);
      await eventually(() => !host.connected().length, "log out");
      assertEquals(await oauth.loadSession(ACCOUNT), null);
    });

    await t.step("when a new login takes over from an old one", async () => {
      await logIn();
      const first = (await oauth.loadSession(ACCOUNT))!.refreshToken;
      await logIn();
      await eventually(() => host.connected().length === 1, "replaced login");
      const kept = (await oauth.loadSession(ACCOUNT))!;
      assert(kept.refreshToken !== first);
      // The one that's left is ours, and still works.
      assertEquals(await oauth.giveBackLogin(kept), true);
      assertEquals(host.connected(), []);
      await destroySession(await withCookie());
    });

    await t.step("when we only wanted to know who someone is", async () => {
      const result = await logIn({ persistSession: false });
      assertEquals(result.did, ACCOUNT);
      await eventually(() => !host.connected().length, "picker login");
    });

    await t.step("when the example app has checked who you are", async () => {
      const started = await startExampleAtprotoOAuth(SITE, ACCOUNT);
      await completeExampleAtprotoOAuthCallback({
        state: started.state,
        code: "code",
        iss: HOST,
        origin: SITE,
        browserBinding: started.browserBinding,
      });
      await eventually(() => !host.connected().length, "example login");
    });

    await t.step("when a login here runs out", async () => {
      await logIn();
      await withCookie();
      const login = (await oauth.loadSession(ACCOUNT))!;
      login.expiresAt = 1;
      const sealed = await oauth.sealSession(login);
      const { OAuthStateCleanup } = await import("./oauth-state-cleanup.ts");
      const clean = () =>
        withDb((c) =>
          new OAuthStateCleanup((did, value) => {
            void oauth.giveBackStoredLogin(did, value);
          }).run(c)
        );
      await withDb((c) =>
        c.execute({
          sql: "UPDATE oauth_session SET value = ?, expires_at = 1",
          args: [sealed],
        })
      );
      await clean();
      assert(await oauth.loadSession(ACCOUNT), "still logged in");
      await withDb((c) => c.execute("UPDATE app_session SET expires_at = 1"));
      await clean();
      assertEquals(await oauth.loadSession(ACCOUNT), null);
      await eventually(() => !host.connected().length, "login that ran out");
    });

    await t.step("when the host logs in someone else", async () => {
      host.state.account = "did:plc:bbbbbbbbbbbbbbbbbbbbbbbb";
      await assertRejects(() => logIn(), Error, "sub mismatch");
      host.state.account = ACCOUNT;
      await eventually(() => !host.connected().length, "wrong account");
      assertEquals(await oauth.loadSession(ACCOUNT), null);
    });

    await t.step("when they log out while it's being renewed", async () => {
      await logIn();
      const cookie = await withCookie();
      host.state.onRefresh = () => destroySession(cookie);
      await ageStoredLogin();
      assertEquals(await oauth.getValidSession(ACCOUNT, { quiet: true }), null);
      host.state.onRefresh = null;
      await eventually(() => !host.connected().length, "renewed login");
    });

    await t.step("and a host that's down doesn't hold up log out", async () => {
      await logIn();
      const login = (await oauth.loadSession(ACCOUNT))!;
      const cookie = await withCookie();
      host.state.down = true;
      host.state.asked = 0;
      // The background tries come later than this test waits, so ask by hand.
      assertEquals(await oauth.giveBackLogin(login, [0, 5, 5]), false);
      assertEquals(host.state.asked, 3);
      assertEquals(warnings, [
        "[oauth] host not told of log out stage=revoke reason=host_revoke_503 host=pds.example",
      ]);
      const back = oauth.giveBackLogin(login, [0, 60]);
      await eventually(() => host.state.asked === 4, "first try");
      host.state.down = false;
      assertEquals(await back, true);
      assertEquals(host.connected(), []);
      await destroySession(cookie);
      assertEquals(await oauth.loadSession(ACCOUNT), null);
    });
  } finally {
    globalThis.fetch = realFetch;
    console.warn = warn;
    for (const [name, value] of before) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
});

Deno.test("a login that's over at the host is over here", async (t) => {
  const realFetch = globalThis.fetch;
  const host = pretendHost();
  globalThis.fetch = host.fetch as typeof fetch;
  const { state, answer } = host;
  const renew = () => oauth.getValidSession(ACCOUNT, { quiet: true });
  try {
    await migrate();
    await logIn();
    const phone = await withCookie();
    const laptop = await withCookie();
    const loggedIn = async () =>
      (await Promise.all([phone, laptop].map(peekSessionUser)))
        .filter(Boolean).length;

    await t.step(
      "but not when it's down, or it's us it won't take",
      async () => {
        for (
          const refusal of [
            () => Promise.reject(new TypeError("connection refused")),
            () => Promise.resolve(answer({ error: "invalid_grant" }, 503)),
            () => Promise.resolve(answer({ error: "invalid_client" }, 401)),
          ]
        ) {
          await ageStoredLogin();
          state.refuse = refusal;
          assertEquals(await renew(), null);
          assertEquals(await loggedIn(), 2);
          assert(await oauth.loadSession(ACCOUNT));
        }
      },
    );

    await t.step("nor when someone else has just renewed it", async () => {
      await ageStoredLogin();
      state.refuse = async () => {
        const login = (await oauth.loadSession(ACCOUNT))!;
        login.accessToken = "theirs";
        login.expiresAt = Date.now() + 3_600_000;
        const sealed = await oauth.sealSession(login);
        await withDb((c) =>
          c.execute({
            sql: "UPDATE oauth_session SET value = ?",
            args: [sealed],
          })
        );
        return answer({ error: "invalid_grant" }, 400);
      };
      assertEquals((await renew())?.accessToken, "theirs");
      assertEquals(await loggedIn(), 2);
    });

    await t.step("on every device", async () => {
      await withDb((c) =>
        c.execute(
          "INSERT INTO app_session VALUES ('bob', 'did:plc:bob', 'bob', 0, 1)",
        )
      );
      await ageStoredLogin();
      state.refuse = null;
      host.logins.length = 0;
      assertEquals(await renew(), null);
      assertEquals(await loggedIn(), 0);
      assertEquals(await oauth.loadSession(ACCOUNT), null);
      const { rows } = await withDb((c) =>
        c.execute("SELECT did FROM app_session")
      );
      assertEquals(rows.map((row) => row.did), ["did:plc:bob"]);
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});

Deno.test("a login keeps the key it was made with", async (t) => {
  const realFetch = globalThis.fetch;
  const host = pretendHost();
  globalThis.fetch = host.fetch as typeof fetch;
  try {
    await migrate();
    // The second is from before we wrote down which key it was.
    for (const clientKid of ["old-key", undefined]) {
      await t.step(clientKid ?? "unnamed", async () => {
        await logIn();
        assertEquals(host.logins.map(({ kid }) => kid), ["site-key"]);
        host.logins[0].kid = "old-key";
        await ageStoredLogin({ clientKid });
        const renewed = await oauth.getValidSession(ACCOUNT);
        assertEquals(renewed?.refreshToken, host.logins[0].refresh);
        await destroySession(await withCookie());
        await eventually(() => !host.logins.length, "log out");
      });
    }
  } finally {
    globalThis.fetch = realFetch;
  }
});
