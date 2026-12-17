import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { prepareStaticAsset, prepareStylesheet } from "./static-assets.ts";

const version = (path: string) => `${path}?v=1`;
const file = (path: string, body: BodyInit | null, init: HeadersInit = {}) =>
  prepareStaticAsset(
    new URL(path, "https://example.com"),
    new Response(body, {
      headers: {
        "cache-control": "no-cache, no-store, max-age=0, must-revalidate",
        "content-length": "9",
        etag: 'W/"one"',
        vary: "If-None-Match",
        ...init,
      },
    }),
    version,
  );

Deno.test("stylesheets ask for the current version of each file they name", () => {
  const css = prepareStylesheet(
    `/* A note */
.a {
  --art: url("/assets/a.avif");
  background: url("data:image/svg+xml,x"), url("https://example.com/b.png");
}
.b
  .c {
  mask: url("/assets/b.svg#top");
}`,
    version,
  );
  assertStringIncludes(css, 'url("/assets/a.avif?v=1")');
  assertStringIncludes(css, 'url("/assets/b.svg#top?v=1")');
  assertStringIncludes(css, 'url("data:image/svg+xml,x")');
  assertStringIncludes(css, 'url("https://example.com/b.png")');
  assertEquals(css.includes("A note"), false);
  // Space between selectors means something, so it stays.
  assertStringIncludes(css, ".b\n.c {");
});

Deno.test("the prepared stylesheet isn't described by the old file's headers", async () => {
  const first = await file("/assets/x.css", 'a{src:url("/f.woff2")}', {
    "cache-control": "public, max-age=31536000, immutable",
  });
  assertEquals(await first.text(), 'a{src:url("/f.woff2?v=1")}');
  assertEquals(first.headers.get("etag"), null);
  assertEquals(first.headers.get("content-length"), null);
  assertStringIncludes(first.headers.get("cache-control")!, "immutable");
  const again = await file("/assets/x.css", "ignored");
  assertEquals(await again.text(), 'a{src:url("/f.woff2?v=1")}');
});

Deno.test("a file without a version can be kept, but must be checked", async () => {
  const image = await file("/assets/a.avif", "image");
  assertEquals(
    image.headers.get("cache-control"),
    "public, max-age=0, must-revalidate",
  );
  assertEquals(image.headers.get("etag"), 'W/"one"');
  assertEquals(await image.text(), "image");
});

Deno.test("pages and private responses are left alone", async () => {
  const page = new Response("x", {
    headers: { "cache-control": "private, no-store", vary: "Cookie" },
  });
  const same = await prepareStaticAsset(
    new URL("https://example.com/account.css"),
    page,
    version,
  );
  assertEquals(same === page, true);
});
