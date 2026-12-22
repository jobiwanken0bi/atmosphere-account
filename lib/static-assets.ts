import { asset } from "fresh/runtime";
import { define } from "../utils.ts";
import { serveByteRange } from "./byte-ranges.ts";
import { serveSmallestCopy } from "./compressed-assets.ts";
import { preferredCompressionEncoding } from "./edge-response.ts";

// Fresh forbids storing any static file that's requested without a version.
const UNVERSIONED = "no-cache, no-store, max-age=0, must-revalidate";

/** Each stylesheet is prepared once. The files can't change while we run. */
const stylesheets = new Map<string, string>();

/**
 * Markup asks for its files by version, so browsers keep them for a year.
 * Stylesheets can't call `asset()`, so every font and picture they named was
 * downloaded again on every page. Give those addresses the same version.
 */
export const staticAssetMiddleware = define.middleware(async (ctx) => {
  const response = await ctx.next();
  // The development server never stores anything, so edits always show.
  if (ctx.config.mode === "development") return response;
  const file = serveByteRange(
    ctx.req,
    await prepareStaticAsset(ctx.url, response),
  );
  return ctx.req.method === "GET" && !ctx.req.headers.has("range") &&
      preferredCompressionEncoding(ctx.req.headers.get("accept-encoding")) ===
        "br"
    ? serveSmallestCopy(ctx.url.pathname, file)
    : file;
});

export async function prepareStaticAsset(
  url: URL,
  response: Response,
  version: (path: string) => string = asset,
): Promise<Response> {
  if (response.headers.get("vary") !== "If-None-Match") return response;
  const headers = new Headers(response.headers);

  // Let the browser keep a copy and ask whether it's still the latest.
  if (headers.get("cache-control") === UNVERSIONED && headers.has("etag")) {
    headers.set("cache-control", "public, max-age=0, must-revalidate");
  }
  if (response.status !== 200 || !url.pathname.endsWith(".css")) {
    return new Response(response.body, { status: response.status, headers });
  }

  // The addresses inside change with each release, even if the file doesn't.
  headers.delete("etag");
  headers.delete("content-length");
  if (!response.body) return new Response(null, { headers });
  let css = stylesheets.get(url.pathname);
  if (css === undefined) {
    css = prepareStylesheet(await response.text(), version);
    stylesheets.set(url.pathname, css);
  } else {
    await response.body.cancel();
  }
  return new Response(css, { headers });
}

/** Add versions, and leave the comments and indentation at home. */
export function prepareStylesheet(
  css: string,
  version: (path: string) => string,
): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(
      /url\("(\/[^"/][^"]*)"\)/g,
      (_, path: string) => `url("${version(path)}")`,
    );
}
