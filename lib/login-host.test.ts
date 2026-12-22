import { assert, assertEquals } from "jsr:@std/assert@1";
import { hostCatalogEntry } from "./host-catalog.ts";
import { HOST_MARKS } from "./host-marks.ts";
import {
  HOST_MARK_PATH,
  knownHost,
  loginHost,
  savedHost,
} from "./login-host.ts";

const at = (issuer: string, page = `${issuer}/oauth/authorize`) =>
  loginHost({ issuer, authorization_endpoint: page });

Deno.test("a host we know is named, with our own copy of its logo", () => {
  assertEquals(at("https://bsky.social"), {
    address: "bsky.social",
    name: "Bluesky",
    picture: "/atmosphere-app-icons/bluesky.jpg",
  });
  assertEquals(at("https://eurosky.social"), {
    address: "eurosky.social",
    name: "Eurosky",
    picture: "/atmosphere-app-icons/eurosky.png",
  });
  // One that's only in the directory we keep by hand.
  const listed = [...HOST_MARKS.keys()].find((host) =>
    host.startsWith("pds.") && hostCatalogEntry(host)
  )!;
  assertEquals(at(`https://${listed}`).name, hostCatalogEntry(listed)!.name);
});

Deno.test("a host that's for one app can use its icon", () => {
  const { name, picture } = at("https://npmx.social");
  assertEquals(name, "npmx");
  assert(picture?.startsWith("https://cdn.bsky.app/img/avatar_thumbnail/"));
});

Deno.test("a host we don't know is shown by its address", () => {
  assertEquals(at("https://pds.you.example"), { address: "pds.you.example" });
});

Deno.test("nobody can borrow a host's name or logo", () => {
  for (
    const issuer of [
      "https://bsky.social.evil.example",
      "https://evilbsky.social",
      "https://bsky.social:8443",
      new URL("https://bskу.social").origin,
    ]
  ) {
    const { name, picture, address } = at(issuer);
    assertEquals([name, picture], [undefined, undefined], issuer);
    assertEquals(address, new URL(issuer).host);
  }
  // Claims to be Bluesky, but asks for the password somewhere else.
  assertEquals(at("https://bsky.social", "https://evil.example/authorize"), {
    address: "evil.example",
  });
  for (
    const url of [
      null,
      "bsky.social",
      "http://bsky.social",
      "https://me@bsky.social",
      "javascript:alert(1)",
    ]
  ) assertEquals(knownHost(url), null, String(url));
});

Deno.test("a saved account leads to its own host's page, or nowhere", () => {
  const page = (url: string | null) => savedHost(url)?.accountPage ?? null;
  // Bluesky keeps accounts on many servers behind one front door.
  assertEquals(
    page("https://shimeji.us-east.host.bsky.network"),
    "https://bsky.social/account",
  );
  assertEquals(page("https://blacksky.app"), "https://blacksky.app/account");
  assertEquals(
    page("https://tranquil.farm"),
    "https://tranquil.farm/app/dashboard",
  );
  for (
    const url of [
      null,
      "https://pds.you.example",
      "https://eurosky.social.evil.example",
      "https://eurosky.social:8443",
      "http://eurosky.social",
    ]
  ) assertEquals(page(url), null, String(url));
});

Deno.test("every logo is a file we have", async () => {
  for (const host of ["bsky.social", ...HOST_MARKS.keys()]) {
    const picture = knownHost(`https://${host}`)?.picture;
    if (!picture?.startsWith("/")) continue;
    assert(picture.startsWith(HOST_MARK_PATH));
    await Deno.stat(new URL(`../static${picture}`, import.meta.url));
  }
});
