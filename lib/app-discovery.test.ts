import { assertEquals } from "jsr:@std/assert@1";
import { retiredAppRoute } from "./app-discovery.ts";
Deno.test("retired app links go only to ATStore and discard private state", () => {
  for (
    const path of [
      "/apps",
      "/apps/",
      "/apps/manage/host",
      "/apps/bluesky",
      "/explore/create",
      "/apps//other.test",
    ]
  ) {
    const url = new URL(
      path + "?state=private&next=https://other.test/#token",
      "https://atmosphereaccount.com",
    );
    for (const method of ["GET", "HEAD"]) {
      const res = retiredAppRoute(method, url.pathname);
      assertEquals(res?.status, 302);
      assertEquals(res?.headers.get("location"), "https://atstore.fyi/#");
      assertEquals(res?.headers.get("referrer-policy"), "no-referrer");
    }
    assertEquals(retiredAppRoute("POST", path)?.status, 410);
  }
  for (
    const path of [
      "/account/developer/apps",
      "/login/select",
      "/appshelf",
      "/hosts",
      "/api/appview/hosts",
      "/api/account/developer/apps",
      "/api/registry/avatar/did:plc:owner",
      "/api/hosts/dashboard/validate",
      "/admin/login-apps",
      "/account/apps/disconnect",
    ]
  ) assertEquals(retiredAppRoute("GET", path), null);
});

Deno.test("retired host connection pages redirect locally and refuse writes", () => {
  for (
    const [path, destination] of [
      ["/hosts/pds.example/manage/apps", "/hosts/pds.example/manage"],
      ["/hosts/pds.example/manage/apps/", "/hosts/pds.example/manage"],
      ["/relationships/confirm", "/account"],
      ["/relationships/confirm/", "/account"],
      ["/account/apps-hosts", "/account"],
      ["/account/products", "/account"],
    ]
  ) {
    const url = new URL(
      path + "?link_intent=private&next=https://other.test/",
      "https://atmosphereaccount.com",
    );
    for (const method of ["GET", "HEAD"]) {
      const response = retiredAppRoute(method, url.pathname);
      assertEquals(response?.status, 303, path);
      assertEquals(response?.headers.get("location"), destination, path);
      assertEquals(response?.headers.get("cache-control"), "no-store", path);
    }
    for (const method of ["POST", "PUT", "DELETE"]) {
      const response = retiredAppRoute(method, url.pathname);
      assertEquals(response?.status, 410, path);
      assertEquals(response?.headers.get("location"), null, path);
    }
  }
  for (
    const path of [
      "/account",
      "/account/type",
      "/hosts/pds.example/manage",
      "/hosts/pds.example/claim",
      "/hosts/pds.example/manage/apps/other",
      "/relationships",
    ]
  ) assertEquals(retiredAppRoute("GET", path), null, path);
});

Deno.test("catalog APIs fail locally, including writes during a rolling upgrade", () => {
  for (
    const path of [
      "/api/apps",
      "/api/appview/apps/home",
      "/api/apps/demo/reviews",
      "/api/admin/app-directory/rescore",
      "/api/registry/profile",
      "/api/registry/profile/demo/reviews",
      "/api/registry/featured",
      "/api/registry/reviews/23",
    ]
  ) {
    for (const method of ["GET", "PUT", "POST", "DELETE"]) {
      const response = retiredAppRoute(method, path);
      assertEquals(response?.status, 410);
      assertEquals(response?.headers.get("location"), null);
    }
  }
});
