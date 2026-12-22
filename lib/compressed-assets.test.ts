import { assert, assertEquals } from "jsr:@std/assert@1";
import { brotliDecompressSync } from "node:zlib";
import { serveSmallestCopy } from "./compressed-assets.ts";

const css = ".sky { color: #022b63; }\n".repeat(200);
const file = (init: HeadersInit = {}) =>
  new Response(css, {
    headers: {
      "cache-control": "public, max-age=31536000, immutable",
      "content-type": "text/css; charset=utf-8",
      etag: '"one"',
      vary: "If-None-Match",
      ...init,
    },
  });

Deno.test("a stylesheet is squeezed once, and nobody waits for it", async () => {
  const store = new Map<string, Uint8Array<ArrayBuffer> | null>();
  const first = await serveSmallestCopy("/home.css", file(), store);
  assertEquals(first.headers.get("content-encoding"), null);
  assertEquals(await first.text(), css);

  for (let i = 0; i < 100 && !store.get("/home.css"); i++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const next = await serveSmallestCopy("/home.css", file(), store);
  const bytes = new Uint8Array(await next.arrayBuffer());
  assertEquals(next.headers.get("content-encoding"), "br");
  assertEquals(next.headers.get("content-length"), String(bytes.length));
  assertEquals(next.headers.get("vary"), "If-None-Match, Accept-Encoding");
  assertEquals(next.headers.get("etag"), 'W/"one"');
  assert(bytes.length < css.length);
  assertEquals(new TextDecoder().decode(brotliDecompressSync(bytes)), css);
});

Deno.test("pages, pictures and private files are never kept", async () => {
  const store = new Map<string, Uint8Array<ArrayBuffer> | null>();
  for (
    const other of [
      { vary: "Cookie" },
      { "cache-control": "private, no-store" },
      { "content-type": "text/html" },
      { "content-type": "image/avif" },
      { "content-encoding": "gzip" },
    ]
  ) {
    const response = file(other as unknown as HeadersInit);
    assertEquals(await serveSmallestCopy("/x", response, store), response);
  }
  assertEquals(store.size, 0);
});
