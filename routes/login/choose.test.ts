import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { b64uDecode, generateEs256KeyPair } from "../../lib/jose.ts";
import type { RememberedAccount } from "../../lib/remembered-accounts.ts";
import type { State } from "../../utils.ts";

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
const { handler: picker } = await import("./select.tsx");
const { handler: checker } = await import("../api/login/selection.ts");
const { handler: starter } = await import("../oauth/login.ts");
const { handler: ender } = await import("../oauth/callback.ts");
const { flushLoginMetrics } = await import("../../lib/login-metrics.ts");
const { createLoginSelectionIntent } = await import(
  "../../lib/login-selection-intent.ts"
);
const { readRememberedAccountsFromHeader, refreshRememberedAccountCookies } =
  await import("../../lib/remembered-accounts.ts");
const { buildSessionCookie, createSession, sessionMiddleware } = await import(
  "../../lib/session.ts"
);
const { registerLoginAppForOwner } = await import(
  "../../lib/atmosphere-login.ts"
);
const { saveDeveloperIdentity } = await import(
  "../../lib/developer-app-access.ts"
);
const { migrate } = await import("../../lib/db.ts");

const SITE = "https://login.atmosphereaccount.com";
const owner = "did:plc:owner";
const request = {
  clientId: "https://field.example.org/client.json",
  returnUri: "https://field.example.org/callback",
  state: "state-value",
  scope: null,
};
const HOUR = 60 * 60;
let sessionCookie = "";
const now = Math.floor(Date.now() / 1000);

type Handler = (
  ctx: { req: Request; url: URL; state: Partial<State> },
) => Promise<Response>;

/** A browser with these accounts saved, that's logged in to our site too. */
async function open(search: string, saved: RememberedAccount[] = []) {
  const url = new URL(`${SITE}/login/select?${search}`);
  const cookies = [
    sessionCookie,
    ...await refreshRememberedAccountCookies(saved),
  ];
  const ctx = {
    req: new Request(url, {
      headers: { cookie: cookies.map((c) => c.split(";")[0]).join("; ") },
    }),
    url,
    state: {},
    next: () => (picker.GET as unknown as Handler)(ctx),
  };
  return await (sessionMiddleware as unknown as Handler)(ctx);
}

/** What the app hears about an account, the first in the list by default. */
async function choose(saved: RememberedAccount[], did = saved[0].did) {
  const link = await createLoginSelectionIntent(request, did);
  const response = await open(`selection=${encodeURIComponent(link)}`, saved);
  assertEquals(response.status, 303);
  const back = new URL(response.headers.get("location")!);
  assertEquals(back.origin + back.pathname, request.returnUri);
  const token = back.searchParams.get("selection_token")!;
  const claims = JSON.parse(
    new TextDecoder().decode(b64uDecode(token.split(".")[1])),
  );
  assertEquals(claims.sub, did);
  assertEquals(back.searchParams.get("handle"), claims.handle);
  const cookie = response.headers.getSetCookie().at(-1);
  return {
    token,
    iss: claims.iss,
    handle: claims.handle,
    pdsUrl: claims.pds_url,
    list: cookie ? await readRememberedAccountsFromHeader(cookie) : null,
  };
}

function check({ token, iss }: { token: string; iss: string }) {
  const url = new URL(`${SITE}/api/login/selection`);
  return (checker.POST as unknown as Handler)({
    req: new Request(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://field.example.org",
      },
      body: JSON.stringify({
        token,
        client_id: request.clientId,
        return_uri: request.returnUri,
        state: request.state,
        iss,
      }),
    }),
    url,
    state: {},
  });
}

/** One person, as the directory and their handle's DNS know them. */
function directory(did: string, handle: string, handleWorks = true) {
  return ((input: string | URL | Request) => {
    const { hostname } = new URL(input instanceof Request ? input.url : input);
    if (hostname === "plc.directory") {
      return Promise.resolve(Response.json({
        id: did,
        alsoKnownAs: [`at://${handle}`],
        service: [{
          id: "#atproto_pds",
          type: "AtprotoPersonalDataServer",
          serviceEndpoint: "https://new-host.example",
        }],
      }));
    }
    return Promise.resolve(Response.json({
      Answer: [{ data: handleWorks ? `"did=${did}"` : '"did=did:plc:other"' }],
    }));
  }) as typeof fetch;
}

/** Do something while the database doesn't answer, and see how often it was
 * asked to. */
async function withoutDatabase<T>(
  run: (asked: () => number) => Promise<T>,
): Promise<T> {
  let asked = 0;
  const { __ATMOSPHERE_DB_RUNTIME_STATE__: db } = globalThis as unknown as {
    __ATMOSPHERE_DB_RUNTIME_STATE__: { client: unknown };
  };
  const client = db.client;
  db.client = {
    execute: () => (asked++, Promise.reject(new Error("it's down"))),
  };
  try {
    return await run(() => asked);
  } finally {
    db.client = client;
  }
}

Deno.test("choosing a saved account", async (t) => {
  const { fetch } = globalThis;
  const offline = () => Promise.reject(new TypeError("no network here"));
  globalThis.fetch = offline;
  try {
    await migrate();
    sessionCookie = buildSessionCookie(
      await createSession({ did: owner, handle: "field.example" }),
    );
    await saveDeveloperIdentity(owner, {
      name: "Field Notes",
      owner,
      homepage: "https://field.example.org/",
      logo: "",
      version: "",
    });
    await registerLoginAppForOwner(owner, {
      clientId: request.clientId,
      allowedReturnUris: [request.returnUri],
    });

    await t.step("one checked today is passed on as it is", async () => {
      const chosen = await choose([{
        did: "did:plc:today",
        handle: "today.example",
        pdsUrl: "https://pds.example",
        checkedAt: now - 23 * HOUR,
      }]);
      assertEquals(chosen.handle, "today.example");
      assertEquals(chosen.pdsUrl, "https://pds.example");
      assertEquals(chosen.list, null);
    });

    await t.step("an older one is looked up, and saved again", async () => {
      for (const checkedAt of [now - 25 * HOUR, undefined]) {
        const did = `did:plc:older${checkedAt ?? ""}`;
        const other = {
          did: "did:plc:other",
          handle: "other.example",
          pdsUrl: null,
        };
        globalThis.fetch = directory(did, "new.example");
        const chosen = await choose([
          {
            did,
            handle: "old.example",
            pdsUrl: "https://old-host.example",
            checkedAt,
          },
          other,
        ]);
        assertEquals(chosen.handle, "new.example");
        assertEquals(chosen.pdsUrl, "https://new-host.example");
        const [first, second] = chosen.list!;
        assertEquals(first.handle, "new.example");
        assertEquals(first.pdsUrl, "https://new-host.example");
        assert(first.checkedAt! >= now);
        assertEquals(second, other);
      }
    });

    await t.step("a handle that stopped working isn't passed on", async () => {
      const did = "did:plc:lost";
      globalThis.fetch = directory(did, "lost.example", false);
      const chosen = await choose([{ did, handle: "lost.example" }]);
      assertEquals(chosen.handle, did);
      assertEquals(chosen.pdsUrl, "https://new-host.example");
      // Their own list still says who it is.
      assertEquals(chosen.list, null);
    });

    await t.step(
      "one we knew this week does while lookups are down",
      async () => {
        globalThis.fetch = () => Promise.reject(new Error("down"));
        const known = (days: number) => ({
          did: `did:plc:down${days}`,
          handle: "known.example",
          pdsUrl: "https://pds.example",
          checkedAt: now - days * 24 * HOUR,
        });
        const recent = await choose([known(6)]);
        assertEquals(recent.handle, "known.example");
        assertEquals([recent.pdsUrl, recent.list], [undefined, null]);
        assertEquals((await choose([known(8)])).handle, "did:plc:down8");

        // The directory can work while nobody can say if the handle still does.
        globalThis.fetch = ((input: string | URL | Request) =>
          String(input).startsWith("https://plc.directory/")
            ? directory(known(5).did, "known.example")(input)
            : Promise.resolve(
              new Response(null, { status: 503 }),
            )) as typeof fetch;
        const partly = await choose([known(5)]);
        assertEquals(partly.handle, "known.example");
        assertEquals(partly.pdsUrl, "https://new-host.example");
        assertEquals(partly.list, null);
      },
    );

    await t.step("the account just chosen goes first in the list", async () => {
      const [first, second] = ["first", "second"].map((name) => ({
        did: `did:plc:${name}`,
        handle: `${name}.example`,
        pdsUrl: null,
        checkedAt: now,
      }));
      const chosen = await choose([first, second], second.did);
      assertEquals(chosen.handle, "second.example");
      assertEquals(chosen.list, [second, first]);
    });

    await t.step("nor is one that can't be looked up in time", async () => {
      const did = "did:plc:slow";
      globalThis.fetch = () =>
        new Promise(() => {});
      const started = Date.now();
      const chosen = await choose([{
        did,
        handle: "slow.example",
        pdsUrl: "https://pds.example",
      }]);
      assert(Date.now() - started < 3_000);
      assertEquals(chosen.handle, did);
      assertEquals(chosen.pdsUrl, undefined);
      assertEquals(chosen.list, null);
      // The app can still check it.
      const checked = await check(chosen);
      assertEquals(checked.status, 200);
      const { active, bound, payload } = await checked.json();
      assertEquals([active, bound, payload.handle], [true, true, did]);
    });
    globalThis.fetch = offline;

    await t.step("the picker works without the database", async () => {
      const saved = [{
        did: "did:plc:today",
        handle: "today.example",
        checkedAt: now,
      }];
      const search = (clientId: string) =>
        new URLSearchParams({
          client_id: clientId,
          return_uri: request.returnUri,
          state: request.state,
        }).toString();
      const chosen = await withoutDatabase(async (asked) => {
        const opened = await open(search(request.clientId), saved);
        assertEquals(opened.status, 200);
        const page = await opened.text();
        assertStringIncludes(page, "Field Notes");
        assertStringIncludes(page, "today.example");
        const chosen = await choose(saved);
        assertEquals(asked(), 0);
        const unknown = await open(
          search("https://new.example.org/client.json"),
        );
        assertEquals(unknown.status, 503);
        return chosen;
      });
      // Whether it's been used can only be known with it, so the app waits.
      const refused = await withoutDatabase(() => check(chosen));
      assertEquals(refused.status, 503);
      assertEquals(refused.headers.get("retry-after"), "5");
      assertEquals(refused.headers.get("cache-control"), "no-store");
      assertEquals(
        refused.headers.get("access-control-allow-origin"),
        "https://field.example.org",
      );
      assertEquals(await refused.json(), {
        active: false,
        bound: false,
        error: "temporarily_unavailable",
      });
      assertEquals((await check(chosen)).status, 200);
      assertEquals((await check(chosen)).status, 401);
    });

    await t.step("all of it is counted, without naming anyone", async () => {
      const call = (get: unknown, path: string) => {
        const url = new URL(path, SITE);
        const req = new Request(url, {
          headers: {
            "user-agent": "Mozilla/5.0",
            "sec-fetch-site": "same-origin",
          },
        });
        return (get as Handler)({ req, url, state: {} });
      };
      await call(
        starter.GET,
        "/oauth/login?handle=did:plc:nobody&action=account&capability=identity",
      );
      await call(ender.GET, "/oauth/callback?state=somewhere-else&code=a");
      const written: string[] = [];
      const { info } = console;
      console.info = (line: string) => written.push(line);
      try {
        flushLoginMetrics();
      } finally {
        console.info = info;
      }
      assertEquals(
        written.map((line) => JSON.parse(line.replace("[login] ", ""))),
        [{
          "choose.ok": 7,
          "choose.ok_no_handle": 3,
          "check.ok": 2,
          "open.ok": 1,
          "open.unavailable_unknown": 1,
          "check.unavailable_unknown": 1,
          "check.token was already used": 1,
          "start.host_unreachable": 1,
          "callback.different_browser": 1,
          failing_apps: { [request.clientId]: 1 },
        }],
      );
    });
  } finally {
    globalThis.fetch = fetch;
    for (const [name, value] of before) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
});
