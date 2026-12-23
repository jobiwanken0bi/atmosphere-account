import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handler, readLoginInputForTest } from "./login.ts";

Deno.test("OAuth login defaults browser requests to identity-only", async () => {
  const input = await readLoginInputForTest(
    new Request(
      "https://atmosphereaccount.com/oauth/login?handle=alice.example&next=%2Faccount",
    ),
  );

  assertEquals(input, {
    handle: "alice.example",
    next: "/account",
    intent: null,
    continuation: null,
    chooseAnotherAccount: false,
    capabilities: ["identity"],
    action: null,
    targetName: null,
  });
});

Deno.test("OAuth login preserves repeated capability upgrades from forms", async () => {
  const input = await readLoginInputForTest(
    new Request("https://atmosphereaccount.com/oauth/login", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams([
        ["handle", " alice.example "],
        ["next", "/apps/create?new=1"],
        ["intent", "project"],
        ["capability", "app"],
        ["capability", "media"],
        ["action", "app"],
        ["name", "Example App"],
      ]),
    }),
  );

  assertEquals(input, {
    handle: "alice.example",
    next: "/apps/create?new=1",
    intent: "project",
    continuation: null,
    chooseAnotherAccount: false,
    capabilities: ["app", "media"],
    action: "app",
    targetName: "Example App",
  });
});

Deno.test("OAuth login preserves repeated capability upgrades from GET navigation", async () => {
  const input = await readLoginInputForTest(
    new Request(
      "https://atmosphereaccount.com/oauth/login?" +
        new URLSearchParams([
          ["handle", "riddims.app"],
          ["next", "/apps/manage?new=1"],
          ["intent", "project"],
          ["capability", "app"],
          ["capability", "media"],
          ["action", "app"],
          ["name", "your app"],
        ]),
    ),
  );

  assertEquals(input, {
    handle: "riddims.app",
    next: "/apps/manage?new=1",
    intent: "project",
    continuation: null,
    chooseAnotherAccount: false,
    capabilities: ["app", "media"],
    action: "app",
    targetName: "your app",
  });
});

Deno.test("OAuth login accepts the explicit bodyless host-claim handoff", async () => {
  const url = "https://atmosphereaccount.com/oauth/login?" +
    "handle=did%3Aplc%3Acveom2iroj3mt747sd4qqnr2&" +
    "next=%2Fhosts%2Fsprk.so%2Fclaim&" +
    "action=host_claim&name=Spark&" +
    "capability=host&capability=media";
  const headers = {
    "x-atmosphere-login": "1",
    "x-atmosphere-login-bodyless": "1",
  };
  const expected: Awaited<ReturnType<typeof readLoginInputForTest>> = {
    handle: "did:plc:cveom2iroj3mt747sd4qqnr2",
    next: "/hosts/sprk.so/claim",
    intent: null,
    continuation: null,
    chooseAnotherAccount: false,
    capabilities: ["host", "media"],
    action: "host_claim",
    targetName: "Spark",
  };

  assertEquals(
    await readLoginInputForTest(
      new Request(url, { method: "POST", headers }),
    ),
    expected,
  );
  assertEquals(
    await readLoginInputForTest(
      // Some proxies represent an empty body as a non-null, empty stream.
      new Request(url, {
        method: "POST",
        headers: { ...headers, "content-length": "0" },
        body: new Uint8Array(),
      }),
    ),
    expected,
  );
});

Deno.test("OAuth login rejects unmarked or non-bodyless query POSTs", async () => {
  const url =
    "https://atmosphereaccount.com/oauth/login?handle=alice.example&" +
    "next=%2Faccount&action=account&capability=identity";

  await assertRejects(() =>
    readLoginInputForTest(new Request(url, { method: "POST" }))
  );
  await assertRejects(() =>
    readLoginInputForTest(
      new Request(url, {
        method: "POST",
        headers: {
          "x-atmosphere-login": "1",
          "x-atmosphere-login-bodyless": "1",
        },
        body: "unexpected",
      }),
    )
  );
});

Deno.test("OAuth login rejects raw scopes disguised as capabilities", async () => {
  const input = await readLoginInputForTest(
    new Request(
      "https://atmosphereaccount.com/oauth/login?handle=alice.example&capability=repo%3A%2A",
    ),
  );
  assertEquals(input.capabilities, null);
});

Deno.test("hosted picker continuation remains explicit in parsed login input", async () => {
  const input = await readLoginInputForTest(
    new Request(
      "https://atmosphereaccount.com/oauth/login?handle=alice.example&continuation=login_selection&capability=app",
    ),
  );
  assertEquals(input.continuation, "login_selection");
  assertEquals(input.capabilities, ["app"]);
});

Deno.test("a link on another site can't log a visitor in to an account it picked", async () => {
  const handle = (handler as unknown as {
    GET: (ctx: { req: Request; url: URL }) => Promise<Response>;
  }).GET;
  const url = new URL(
    "https://atmosphereaccount.com/oauth/login?handle=stranger.example&next=%2Faccount&action=account&capability=identity",
  );
  for (const site of ["cross-site", "same-site", "none"]) {
    const response = await handle({
      url,
      req: new Request(url, {
        headers: { "user-agent": "Mozilla/5.0", "sec-fetch-site": site },
      }),
    });
    assertEquals(response.status, 303);
    assertEquals(
      response.headers.get("set-cookie")?.includes("oauth") ?? false,
      false,
    );
    const target = new URL(response.headers.get("location")!, url);
    assertEquals(target.origin, url.origin);
    assertEquals(target.pathname, "/signin");
    assertEquals(target.searchParams.get("handle"), "stranger.example");
    assertEquals(target.searchParams.get("next"), "/account");
    // So it's shown to someone who's already logged in too.
    assertEquals(target.searchParams.get("choose"), "another");
  }
});

Deno.test("a whole campus can log in, but one account can't be tried without end", async () => {
  const before = Deno.env.get("TURSO_DATABASE_URL");
  Deno.env.set("TURSO_DATABASE_URL", "file::memory:");
  const warn = console.warn;
  console.warn = () => {};
  // None of these is a real handle, so nobody else's server is asked.
  const start = async (handle: string) => {
    const url = new URL("http://127.0.0.1:5173/oauth/login?next=%2Faccount");
    url.searchParams.set("handle", handle);
    return (await (handler as unknown as {
      GET: (ctx: { req: Request; url: URL }) => Promise<Response>;
    }).GET({
      url,
      req: new Request(url, {
        headers: {
          "user-agent": "Mozilla/5.0",
          "sec-fetch-site": "same-origin",
        },
      }),
    })).status;
  };
  try {
    for (let i = 0; i < 310; i++) assertEquals(await start(""), 400);
    const tries = [];
    for (let i = 0; i < 12; i++) tries.push(await start("maya"));
    assertEquals(tries, [...Array(10).fill(303), 429, 429]);
    for (let i = 0; i < 290; i++) {
      assertEquals(await start(`student-${i}`), 303);
    }
    assertEquals(await start("one-too-many"), 429);
  } finally {
    console.warn = warn;
    if (before === undefined) Deno.env.delete("TURSO_DATABASE_URL");
    else Deno.env.set("TURSO_DATABASE_URL", before);
  }
});
