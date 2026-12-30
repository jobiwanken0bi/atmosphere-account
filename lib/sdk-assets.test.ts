import { assert, assertEquals } from "jsr:@std/assert@1";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { compressResponse } from "./edge-response.ts";
import { prepareSdkFile, sdkFileResponse } from "./sdk-assets.ts";

const file = await prepareSdkFile("static/atmosphere-login.js");
const get = (headers: HeadersInit = {}, released = false) => {
  const req = new Request("https://login.example/atmosphere-login.js", {
    headers,
  });
  // As it leaves the server, after the middleware that compresses pages.
  return compressResponse(req, sdkFileResponse(req, file, released, false));
};

Deno.test("the button script arrives whole however it's compressed", async () => {
  for (
    const [accept, encoding, unpack] of [
      ["gzip, deflate, br, zstd", "br", brotliDecompressSync],
      ["gzip", "gzip", gunzipSync],
      ["identity", null, (bytes: Uint8Array) => bytes],
    ] as const
  ) {
    const response = get({ "accept-encoding": accept });
    assertEquals(response.headers.get("content-encoding"), encoding);
    assertEquals(response.headers.get("vary"), "Accept-Encoding");
    const bytes = new Uint8Array(await response.arrayBuffer());
    assertEquals(new Uint8Array(unpack(bytes)), file.plain);
  }
});

Deno.test("a browser that has the button script isn't sent it again", async () => {
  const etag = get({ "accept-encoding": "br" }).headers.get("etag")!;
  const again = get({ "accept-encoding": "gzip", "if-none-match": etag });
  assertEquals(again.status, 304);
  assertEquals(await again.text(), "");
  assertEquals(again.headers.get("etag"), etag);
  assertEquals(get({ "if-none-match": 'W/"older"' }).status, 200);
});

Deno.test("any website may load the button script, and keep it", () => {
  const latest = get().headers;
  assertEquals(latest.get("access-control-allow-origin"), "*");
  assertEquals(latest.get("cross-origin-resource-policy"), "cross-origin");
  assert(latest.get("cache-control")!.includes("stale-while-revalidate="));
  assert(get({}, true).headers.get("cache-control")!.includes("immutable"));
});
