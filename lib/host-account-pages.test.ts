import { assert, assertEquals } from "jsr:@std/assert@1";
import { knownAccountHostForPicker } from "./account-hosts.ts";
import {
  checkedAccountPage,
  hostsWithCheckedAccountPage,
} from "./host-account-pages.ts";
import { hostCatalogEntry } from "./host-catalog.ts";

Deno.test("every account page belongs to a host we list, once", () => {
  const hosts = hostsWithCheckedAccountPage();
  assertEquals(new Set(hosts).size, hosts.length);
  for (const host of hosts) {
    assert(
      hostCatalogEntry(host) || knownAccountHostForPicker(`https://${host}`),
      host,
    );
    const page = new URL(checkedAccountPage(host)!);
    assertEquals([page.protocol, page.search], ["https:", ""], host);
  }
});

Deno.test("each kind of host opens where its software keeps the page", () => {
  assertEquals(
    ["eurosky.social", "tranquil.farm", " BSKY.network ", "sprk.so"]
      .map(checkedAccountPage),
    [
      "https://eurosky.social/account",
      "https://tranquil.farm/app/dashboard",
      "https://bsky.social/account",
      "https://pds.sprk.so/account",
    ],
  );
  // Nothing is there, or nobody has looked.
  for (const host of ["atproto.brid.gy", "margin.cafe", "you.example", ""]) {
    assertEquals(checkedAccountPage(host), null, host);
  }
});
