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
const env: Record<string, string> = {
  OAUTH_PRIVATE_JWK: JSON.stringify(siteKey.privateJwk),
  OAUTH_KID: "site-key",
  ATMOSPHERE_DB_BACKEND: "turso",
  TURSO_DATABASE_URL: "file::memory:",
};
const before = new Map(
  Object.keys(env).map((name) => [name, Deno.env.get(name)]),
);
for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
const oauth = await import("./oauth.ts");
const { createSession, destroySession, buildSessionCookie } = await import(
  "./session.ts"
);
const { completeExampleAtprotoOAuthCallback, startExampleAtprotoOAuth } =
  await import("./example-atproto-oauth.ts");
const { migrate, withDb } = await import("./db.ts");

interface Login {
  client: string;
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
    nonce: "first",
    grant: null as string | null,
    onRefresh: null as null | (() => Promise<void>),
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
    assert(await verifyEs256(signed, siteKey.publicJwk), "bad client");
    const who = read(signed.split(".")[1]);
    assertEquals([who.iss, who.aud], [client, HOST]);
    return { client, key: await sha256B64u(JSON.stringify([jwk.x, jwk.y])) };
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
    const form = new URLSearchParams(String(init.body ?? ""));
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
      login.client === from.client && login.key === from.key;
    if (url === `${HOST}/oauth/token`) {
      const refresh = randomB64u(16);
      if (form.get("grant_type") === "refresh_token") {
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

  return { fetch, state, connected: () => logins.map(({ client }) => client) };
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

async function eventually(check: () => boolean, what: string) {
  for (let tries = 0; tries < 200; tries++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`never happened: ${what}`);
}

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
      const session = (await oauth.loadSession(ACCOUNT))!;
      session.expiresAt = Date.now() - 1;
      const sealed = await oauth.sealSession(session);
      await withDb((c) =>
        c.execute({ sql: "UPDATE oauth_session SET value = ?", args: [sealed] })
      );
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
