import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  adminAuthorizationHref,
  developerAuthorizationHref,
} from "./oauth-entry-context.ts";

Deno.test("developer authorization keeps the complete safe return path", () => {
  assertEquals(
    developerAuthorizationHref(
      new URL("https://atmosphereaccount.com/account/developer/apps?new=1"),
    ),
    "/signin?next=%2Faccount%2Fdeveloper%2Fapps%3Fnew%3D1&action=developer&capability=identity",
  );
});

Deno.test("admin authorization uses the contextual identity picker", () => {
  assertEquals(
    adminAuthorizationHref(
      new URL("https://atmosphereaccount.com/admin/reviews?status=open"),
    ),
    "/signin?next=%2Fadmin%2Freviews%3Fstatus%3Dopen&action=admin&capability=identity",
  );
});
