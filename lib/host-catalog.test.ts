import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  hiddenCatalogHosts,
  HOST_CATALOG,
  hostApps,
  hostCatalogEntry,
} from "./host-catalog.ts";

Deno.test("every catalog host is a plain lowercase domain with usable details", () => {
  for (const [host, known] of Object.entries(HOST_CATALOG)) {
    assert(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host), host);
    for (
      const url of [known.homepageUrl, known.signupUrl, known.supportUrl]
    ) {
      if (url) assertEquals(new URL(url).protocol, "https:", `${host} ${url}`);
    }
    if (known.description) {
      assert(known.description.length <= 200, `${host} description is long`);
      // An address people can write to belongs on the host's own site.
      assert(!/\S@\S+\.\S/.test(known.description), `${host} has an email`);
    }
    if (known.profileHandle) {
      assert(!/[@/]/.test(known.profileHandle), `${host} handle`);
    }
    if (known.avatar) {
      assert(known.profileHandle, `${host} has a picture from nowhere`);
      assert(
        /^did:(plc:[a-z2-7]{24}|web:[a-z0-9.-]+)\/baf[a-z2-7]{50,}$/.test(
          known.avatar,
        ),
        `${host} picture`,
      );
    }
  }
});

Deno.test("every app a host lists opens itself, and its own page in ATStore", () => {
  for (const host of Object.keys(HOST_CATALOG)) {
    for (const app of hostApps(host)) {
      assert(app.name, `${host} ${app.slug}`);
      assertEquals(
        app.url,
        `https://atstore.fyi/products/${encodeURIComponent(app.slug)}`,
      );
      assertEquals(new URL(app.site).protocol, "https:", app.slug);
      assert(!app.site.includes("atstore.fyi"), `${app.slug} opens ATStore`);
      if (app.iconUrl) {
        assert(app.iconUrl.startsWith("https://cdn.bsky.app/img/"), host);
      }
    }
  }
  assertEquals(hostApps("nobody.example"), []);
});

Deno.test("catalog lookups ignore letter case and inherited names", () => {
  assertEquals(
    hostCatalogEntry(" BSKY.network "),
    HOST_CATALOG["bsky.network"],
  );
  assertEquals(hostCatalogEntry("constructor"), null);
});

Deno.test("personal and test servers never advertise a sign-up page", () => {
  for (const [host, known] of Object.entries(HOST_CATALOG)) {
    if (known.kind === "personal" || known.kind === "test") {
      assertEquals(known.signupUrl, undefined, host);
    }
  }
  assert(hiddenCatalogHosts().length > 0);
});
