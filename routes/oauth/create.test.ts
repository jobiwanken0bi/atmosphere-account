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
