import { brotliCompress, constants } from "node:zlib";

/**
 * Compressing on the way out has to be quick, so it can't be thorough. Our own
 * scripts and stylesheets never change while we run, though. Squeeze each one
 * properly, once, and every visitor after that gets the smaller copy without
 * it being compressed again.
 */
const smallest = new Map<string, Uint8Array<ArrayBuffer> | null>();
const SMALL_ENOUGH = 1_024;

/** Fresh marks every file it serves from disk this way. */
function isStaticText(response: Response): boolean {
  const type = response.headers.get("content-type") ?? "";
  return response.status === 200 &&
    response.headers.get("vary") === "If-None-Match" &&
    /immutable/.test(response.headers.get("cache-control") ?? "") &&
    !response.headers.has("content-encoding") &&
    /^(text\/(css|javascript)|application\/javascript|image\/svg\+xml)\b/
      .test(type);
}

/**
 * Takes a static file's response and returns its best copy, if there is one
 * yet. The first visitor doesn't wait for it: they get the usual quick one.
 */
export async function serveSmallestCopy(
  path: string,
  response: Response,
  store = smallest,
): Promise<Response> {
  if (!response.body || !isStaticText(response)) return response;
  const ready = store.get(path);
  if (!ready) {
    if (ready === null) return response;
    store.set(path, null);
    const text = new Uint8Array(await response.arrayBuffer());
    if (text.length > SMALL_ENOUGH) {
      brotliCompress(text, {
        params: {
          [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
          [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
          [constants.BROTLI_PARAM_SIZE_HINT]: text.length,
        },
      }, (error, result) => {
        if (!error) store.set(path, new Uint8Array(result));
      });
    }
    return new Response(text, response);
  }
  await response.body.cancel();
  const headers = new Headers(response.headers);
  headers.set("content-encoding", "br");
  headers.set("content-length", String(ready.length));
  headers.append("vary", "Accept-Encoding");
  const etag = headers.get("etag");
  if (etag && !etag.startsWith("W/")) headers.set("etag", `W/${etag}`);
  return new Response(ready, { headers });
}
