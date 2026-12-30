import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { accountCreationProxyFailureRedirect, handler } from "./create.ts";

Deno.test("account creation proxy outages return to the contextual chooser", () => {
  const redirect = accountCreationProxyFailureRedirect(
    new URL(
      "https://atmosphereaccount.com/oauth/create?host=host.example&next=%2Fhosts%2Fclaim%3Fdomain%3Dhost.example&action=host_claim&capability=host&capability=media&name=Tangled",
    ),
  );
  const url = new URL(redirect ?? "", "https://atmosphereaccount.com");
  assertEquals(url.pathname, "/signin");
  assertEquals(url.searchParams.get("mode"), "create");
  assertEquals(url.searchParams.get("create_error"), "creation_unavailable");
  assertEquals(
    url.searchParams.get("next"),
    "/hosts/claim?domain=host.example",
  );
  assertEquals(url.searchParams.get("action"), "host_claim");
  assertEquals(url.searchParams.getAll("capability"), ["host", "media"]);
  assertEquals(url.searchParams.get("name"), "Tangled");
});

Deno.test("account creation proxy recovery rejects management-only contexts", () => {
  assertEquals(
    accountCreationProxyFailureRedirect(
      new URL(
        "https://atmosphereaccount.com/oauth/create?host=host.example&next=%2Fhosts%2Fhost.example%2Fmanage&action=host_manage&capability=host&capability=media",
      ),
    ),
    null,
  );
});

Deno.test("account creation failures never log raw exception details", async () => {
  const source = await Deno.readTextFile(
    new URL("./create.ts", import.meta.url),
  );
  assertEquals(source.includes('start failed:", err'), false);
  assertEquals(source.includes('proxy failed:", err'), false);
});

Deno.test("a crawler following a sign-up link gets our page, not a real sign-up", async () => {
  const handle = (handler as unknown as {
    GET: (ctx: { req: Request; url: URL }) => Promise<Response>;
  }).GET;
  const url = new URL(
    "https://atmosphereaccount.com/oauth/create?host=host.example&next=%2Faccount&action=account&capability=identity",
  );
  const response = await handle({
    url,
    req: new Request(url, {
      headers: { "user-agent": "meta-externalagent/1.1", accept: "*/*" },
    }),
  });
  assertEquals(response.status, 303);
  assertEquals(response.headers.get("set-cookie"), null);
  const target = new URL(response.headers.get("location")!, url);
  assertEquals(target.pathname, "/signin");
  assertEquals(target.searchParams.get("mode"), "create");
  assertEquals(target.searchParams.get("create_error"), null);
});

Deno.test("someone creating an account for an app can still get back to it", () => {
  const picker =
    "/login/select?client_id=https%3A%2F%2Fapp.example%2Fclient.json&return_uri=https%3A%2F%2Fapp.example%2Fback&state=s";
  const redirect = accountCreationProxyFailureRedirect(
    new URL(
      `https://login.atmosphereaccount.com/oauth/create?host=host.example&next=${
        encodeURIComponent(picker)
      }&action=account&capability=identity`,
    ),
  );
  const url = new URL(redirect ?? "", "https://login.atmosphereaccount.com");
  assertEquals(url.searchParams.get("next"), picker);
  assertEquals(url.searchParams.get("continuation"), "login_selection");
});

Deno.test("sign-ups are counted once they make sense, and our own trouble isn't the host's", async () => {
  const before = Deno.env.get("TURSO_DATABASE_URL");
  Deno.env.set("TURSO_DATABASE_URL", "file::memory:");
  const start = async (more = "") => {
    const url = new URL(
      `http://127.0.0.1:5173/oauth/create?host=nobody.example&next=%2Faccount${more}`,
    );
    const response = await (handler as unknown as {
      GET: (ctx: { req: Request; url: URL }) => Promise<Response>;
    }).GET({
      url,
      req: new Request(url, {
        headers: {
          "user-agent": "Mozilla/5.0",
          "sec-fetch-site": "same-origin",
        },
      }),
    });
    const location = response.headers.get("location");
    return location
      ? new URL(location, url).searchParams.get("create_error")
      : response.status;
  };
  try {
    const { migrate, withDb } = await import("../../lib/db.ts");
    await migrate();
    for (let i = 0; i < 130; i++) {
      assertEquals(await start("&continuation=login_selection"), 400);
    }
    for (let i = 0; i < 119; i++) {
      assertEquals(await start(), "host_unavailable");
    }
    const db = await withDb((c) => Promise.resolve(c));
    const { execute } = db;
    db.execute = ((query: string | { sql: string }, args?: unknown[]) =>
      (typeof query === "string" ? query : query.sql).includes("account_host")
        ? Promise.reject(new Error("down"))
        : execute.call(db, query as string, args)) as typeof execute;
    assertEquals(await start(), "creation_unavailable");
    db.execute = execute;
    assertEquals(await start(), 429);
  } finally {
    if (before === undefined) Deno.env.delete("TURSO_DATABASE_URL");
    else Deno.env.set("TURSO_DATABASE_URL", before);
  }
});
