import { assertEquals, assertMatch } from "jsr:@std/assert@1";
import { generateEs256KeyPair } from "../../lib/jose.ts";

// The signing key is read once, when the module loads.
const key = await generateEs256KeyPair();
const env: Record<string, string> = {
  OAUTH_PRIVATE_JWK: JSON.stringify(key.privateJwk),
  OAUTH_PUBLIC_JWK: JSON.stringify({ ...key.publicJwk, kid: "site-key" }),
  OAUTH_KID: "site-key",
  ATMOSPHERE_DB_BACKEND: "turso",
  TURSO_DATABASE_URL: "file::memory:",
};
const before = new Map(
  Object.keys(env).map((name) => [name, Deno.env.get(name)]),
);
for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
const { handler } = await import("./create.ts");
const { handler: checker } = await import("../api/login/selection.ts");
const { handler: exampleStart } = await import(
  "../examples/atmosphere-login/start.ts"
);
const { handler: exampleCallback } = await import(
  "../examples/atmosphere-login/callback.tsx"
);
const { handler: exampleOAuthCallback } = await import(
  "../examples/atmosphere-login/oauth/callback.ts"
);
const { signSignupHost } = await import("../../lib/atmosphere-login.ts");
const { verifyAtmosphereSelectionToken, verifyAtmosphereSignupToken } =
  await import("../../lib/atmosphere-login-sdk.ts");
const { getAccountHost } = await import("../../lib/account-hosts.ts");
const { refreshHostOAuthCreationEvidence } = await import(
  "../../lib/host-oauth-creation.ts"
);
const { migrate, withDb } = await import("../../lib/db.ts");

const SITE = "https://atmosphereaccount.com";
const HOST = "https://host.example.com";
const APP = "http://127.0.0.1:3000/client.json";
const BACK = "http://127.0.0.1:3000/callback";

type Handler = (ctx: {
  req: Request;
  url: URL;
  state?: Record<string, unknown>;
  render?: (page: { props: Record<string, unknown> }) => Response;
}) => Promise<Response>;

/** A host that lets apps start a signup, until a test changes that. */
function pretendHost() {
  const state = {
    down: false,
    prompts: ["login", "create"],
    signups: 0,
    lastApp: "",
  };
  return {
    state,
    fetch: ((input: string | URL | Request, init: RequestInit = {}) => {
      const { origin, pathname } = new URL(
        input instanceof Request ? input.url : input,
      );
      if (origin !== HOST || state.down) {
        return Promise.reject(new TypeError("nobody there"));
      }
      switch (pathname) {
        case "/.well-known/oauth-protected-resource":
          return Promise.resolve(Response.json({
            resource: HOST,
            authorization_servers: [HOST],
          }));
        case "/.well-known/oauth-authorization-server":
          return Promise.resolve(Response.json({
            issuer: HOST,
            authorization_endpoint: `${HOST}/oauth/authorize`,
            token_endpoint: `${HOST}/oauth/token`,
            pushed_authorization_request_endpoint: `${HOST}/oauth/par`,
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
            prompt_values_supported: state.prompts,
          }));
        case "/oauth/par": {
          const form = new URLSearchParams(String(init.body));
          if (form.get("prompt") === "create") state.signups++;
          state.lastApp = form.get("client_id") ?? "";
          return Promise.resolve(Response.json(
            { request_uri: "urn:request", expires_in: 60 },
            { status: 201, headers: { "dpop-nonce": "one" } },
          ));
        }
        default:
          return Promise.resolve(new Response(null, { status: 404 }));
      }
    }) as typeof fetch,
  };
}

/** Someone picks a host on our screen, for an app. */
async function choose(
  request: Record<string, string> = {},
  host = "host.example.com",
) {
  const url = new URL(`${SITE}/oauth/create?${new URLSearchParams({
    host,
    next: `/login/select?${new URLSearchParams({
      client_id: APP,
      return_uri: BACK,
      state: "state-value",
      ...request,
    })}`,
    continuation: "login_selection",
    capability: "identity",
  })}`);
  const response = await (handler as unknown as { GET: Handler }).GET({
    url,
    req: new Request(url, {
      headers: { "user-agent": "Mozilla/5.0", "sec-fetch-site": "same-origin" },
    }),
  });
  assertEquals(response.status, 303);
  assertEquals(response.headers.get("cache-control"), "no-store");
  return {
    to: new URL(response.headers.get("location")!, SITE),
    cookies: response.headers.getSetCookie(),
  };
}

const minutesLeft = async () => {
  const { rows } = await withDb((c) =>
    c.execute("SELECT expires_at FROM oauth_state")
  );
  await withDb((c) => c.execute("DELETE FROM oauth_state"));
  return rows.map((row) =>
    Math.round((Number(row.expires_at) - Date.now()) / 60_000)
  );
};

Deno.test("choosing a host for an app's new account", async (t) => {
  const real = { fetch: globalThis.fetch, warn: console.warn };
  const host = pretendHost();
  globalThis.fetch = host.fetch;
  console.warn = () => {};
  try {
    await migrate();
    const at = Date.now();
    await withDb((c) =>
      c.execute({
        sql: `INSERT INTO account_host (host, display_name, service_endpoint,
            signup_status, verification_status, observed_account_count,
            observed_active_account_count, last_active_at,
            last_indexed_account_at, created_at, updated_at)
          VALUES (?, 'Example Host', ?, 'open', 'verified', 9, 9, ?, ?, ?, ?)`,
        args: ["host.example.com", HOST, at, at, at, at],
      })
    );
    await refreshHostOAuthCreationEvidence({
      hosts: [(await getAccountHost("host.example.com"))!],
      fetchImpl: host.fetch,
    });

    await t.step("an app that asked for it is sent the host", async () => {
      const { to, cookies } = await choose({
        signup: "host",
        scope: "atproto",
      });
      assertEquals(to.origin + to.pathname, BACK);
      const token = to.searchParams.get("selection_token")!;
      assertEquals(Object.fromEntries(to.searchParams), {
        iss: SITE,
        client_id: APP,
        signup_host: HOST,
        state: "state-value",
        selection_token: token,
      });
      // Nothing was started here, so there's nothing to come back to.
      assertEquals(cookies, []);
      assertEquals(await minutesLeft(), []);
      assertEquals(host.state.signups, 0);

      const options = {
        token,
        publicJwk: key.publicJwk,
        expectedIssuer: SITE,
        expectedAudience: APP,
        expectedState: "state-value",
        expectedReturnUri: BACK,
      };
      const answer = await verifyAtmosphereSignupToken(options);
      assertEquals(answer.ok && answer.claims.signup_host, HOST);
      assertEquals(answer.ok && answer.claims.scope, "atproto");
      // Nobody can mistake it for a login.
      const login = await verifyAtmosphereSelectionToken(options);
      assertEquals(!login.ok && login.error, "unexpected token type");
      const url = new URL(`${SITE}/api/login/selection`);
      const checked = await (checker as unknown as { POST: Handler }).POST({
        url,
        req: new Request(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            token,
            client_id: APP,
            return_uri: BACK,
            state: "state-value",
            iss: SITE,
          }),
        }),
      });
      assertEquals(checked.status, 401);
    });

    await t.step("any other app gets the finished account", async () => {
      const { to, cookies } = await choose();
      assertEquals(to.origin, HOST);
      assertEquals(host.state.signups, 1);
      // An hour, since they might be waiting for an email.
      assertEquals(cookies.length, 1);
      assertMatch(cookies[0], /; Max-Age=3600;/);
      assertEquals(await minutesLeft(), [60]);
    });

    await t.step("a host that can't take them brings them back", async () => {
      const problem = async (name?: string) => {
        const { to } = await choose({ signup: "host" }, name);
        assertEquals(to.origin + to.pathname, `${SITE}/signin`);
        const next = new URL(to.searchParams.get("next")!, SITE);
        assertEquals(next.searchParams.get("signup"), "host");
        return to.searchParams.get("create_error");
      };
      assertEquals(await problem("nobody.example"), "host_unavailable");
      host.state.prompts = ["login"];
      assertEquals(await problem(), "host_unavailable");
      host.state.down = true;
      assertEquals(await problem(), "creation_unavailable");
    });

    await t.step(
      "nothing is sent to an address that isn't the app's",
      async () => {
        host.state.down = false;
        host.state.prompts = ["create"];
        const { to } = await choose({
          signup: "host",
          return_uri: "http://127.0.0.1:4000/elsewhere",
          client_id: "https://unknown.example.com/client.json",
        });
        // The picker is where a developer finds out.
        assertEquals(to.origin + to.pathname, `${SITE}/login/select`);
        assertEquals(to.searchParams.get("selection_token"), null);
      },
    );

    await t.step("our example app asks that host for the account", async () => {
      const example = `${SITE}/examples/atmosphere-login`;
      /** Someone opens one of its addresses in their browser. */
      const visit = async (route: unknown, address: string, cookie = "") => {
        let checks: { label: string; ok: boolean }[] = [];
        const url = new URL(address, SITE);
        const response = await (route as { GET: Handler }).GET({
          url,
          req: new Request(url, { headers: { cookie } }),
          state: {},
          render: ({ props }) => {
            checks = props.checks as typeof checks;
            return new Response();
          },
        });
        return {
          to: response.headers.get("location"),
          cookie: response.headers.getSetCookie()[0],
          failed: checks.filter(({ ok }) => !ok).map(({ label }) => label),
        };
      };
      const pressed = await visit(exampleStart, `${example}/start?create=1`);
      const asked = new URL(pressed.to!).searchParams;
      assertEquals(asked.get("prompt"), "create");
      assertEquals(asked.get("signup"), "host");
      assertMatch(pressed.cookie, /; Max-Age=3600;/);

      const clientId = asked.get("client_id")!;
      const returnUri = asked.get("return_uri")!;
      const answer = async (signupHost: string) => {
        const { token } = await signSignupHost({
          app: {
            clientId,
            appName: "Example",
            identityAvailable: true,
            loginAvailability: "available",
          } as Parameters<typeof signSignupHost>[0]["app"],
          signupHost,
          issuer: SITE,
          returnUri,
          state: asked.get("state")!,
        });
        return `${returnUri}?${new URLSearchParams({
          client_id: clientId,
          signup_host: signupHost,
          state: asked.get("state")!,
          selection_token: token,
        })}`;
      };
      const mine = pressed.cookie.split(";")[0];
      const back = await answer(HOST);
      const stranger = await visit(exampleCallback, back);
      assertEquals([stranger.to, stranger.failed], [null, ["State"]]);

      host.state.signups = 0;
      const sent = await visit(exampleCallback, back, mine);
      assertEquals(new URL(sent.to!).origin, HOST);
      assertEquals(host.state.signups, 1);
      assertEquals(
        host.state.lastApp,
        `${example}/oauth/client-metadata.json`,
      );
      assertMatch(sent.cookie, /; Max-Age=3600;/);
      const again = await visit(exampleCallback, back, mine);
      assertEquals([again.to, again.failed], [null, ["Replay key"]]);
      assertEquals(host.state.signups, 1);

      // They might have an account by now, so the page has to say so.
      const flow = sent.cookie.split(";")[0];
      const flowState = flow.split("=")[0].slice(-32);
      const no = await visit(
        exampleOAuthCallback,
        `${example}/oauth/callback?state=${flowState}&error=access_denied`,
        flow,
      );
      assertEquals(no.to, "/examples/atmosphere-login/app?signed_in=0");
      assertMatch(no.cookie, /; Max-Age=0;/);
      const down = await visit(
        exampleCallback,
        await answer("https://down.example.com"),
        mine,
      );
      assertEquals(down.to, "/examples/atmosphere-login/app?signed_in=0");
    });
  } finally {
    globalThis.fetch = real.fetch;
    console.warn = real.warn;
    for (const [name, value] of before) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
});
