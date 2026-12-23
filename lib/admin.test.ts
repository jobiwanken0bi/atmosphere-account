import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { withEnv } from "./test-env.ts";

Deno.test("an admin's login is only trusted for half a day", async () => {
  // The list is read once, when the module loads.
  await withEnv({ ADMIN_DIDS: "did:plc:admin" }, async () => {
    const { adminLoginIsOld, requireAdminApi } = await import("./admin.ts");
    const { handler } = await import("../routes/admin/_middleware.ts");
    const hoursAgo = (hours: number) => Date.now() - hours * 60 * 60_000;
    assertEquals(adminLoginIsOld({ loggedInAt: hoursAgo(11) }), false);
    assertEquals(adminLoginIsOld({ loggedInAt: hoursAgo(13) }), true);
    assertEquals(adminLoginIsOld({}), true);

    const visit = async (did: string, hours: number) => {
      const req = new Request("https://site.example/admin/login-apps?page=2");
      const state = { user: { did, loggedInAt: hoursAgo(hours) } };
      const page = await handler({
        req,
        url: new URL(req.url),
        state,
        next: () => Promise.resolve(new Response("the admin page")),
        // deno-lint-ignore no-explicit-any
      } as any) as Response;
      const api = requireAdminApi({ req, state });
      return {
        page: page.status,
        api: api.ok ? 200 : api.response.status,
        to: page.headers.get("location") ?? "",
      };
    };
    assertEquals(await visit("did:plc:admin", 1), {
      page: 200,
      api: 200,
      to: "",
    });
    assertEquals(await visit("did:plc:someone", 1), {
      page: 404,
      api: 403,
      to: "",
    });
    const old = await visit("did:plc:admin", 24);
    assertEquals([old.page, old.api], [303, 401]);
    assertStringIncludes(old.to, "/signin?");
    // Otherwise it would come straight back here with the same old login.
    assertStringIncludes(old.to, "permission=required");
    assertStringIncludes(
      decodeURIComponent(old.to),
      "next=/admin/login-apps?page=2",
    );
  });
});
