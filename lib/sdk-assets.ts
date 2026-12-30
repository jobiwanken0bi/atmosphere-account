import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { brotliCompress, gzip } from "node:zlib";
import { define } from "../utils.ts";
import { preferredCompressionEncoding } from "./edge-response.ts";
import { IS_DEV } from "./env.ts";

const LATEST = /^\/(atmosphere-login(?:-server)?\.js)$/;
const RELEASED = /^\/(sdk\/\d+\.\d+\.\d+\/atmosphere-login(?:-server)?\.js)$/;

interface SdkFile {
  tag: string;
  plain: Uint8Array<ArrayBuffer>;
  br: Uint8Array<ArrayBuffer>;
  gzip: Uint8Array<ArrayBuffer>;
}

/** The files can't change while we run, so each is read and squeezed once. */
const files = new Map<string, Promise<SdkFile>>();

function prepareOnce(path: string): Promise<SdkFile> {
  let file = files.get(path);
  if (!file) {
    file = prepareSdkFile(path);
    files.set(path, file);
    file.catch(() => files.delete(path));
  }
  return file;
}

export async function prepareSdkFile(path: string): Promise<SdkFile> {
  const plain = await Deno.readFile(path);
  return {
    tag: `"${createHash("sha256").update(plain).digest("base64url")}"`,
    plain,
    br: new Uint8Array(await promisify(brotliCompress)(plain)),
    gzip: new Uint8Array(await promisify(gzip)(plain)),
  };
}

/** The files other websites load, or save, to offer Login with Atmosphere. */
export const sdkAssetMiddleware = define.middleware(async (ctx) => {
  if (ctx.req.method !== "GET" && ctx.req.method !== "HEAD") {
    return ctx.next();
  }
  const released = ctx.url.pathname.match(RELEASED)?.[1];
  const path = released ?? ctx.url.pathname.match(LATEST)?.[1];
  if (!path) return ctx.next();

  const file = await (IS_DEV ? prepareSdkFile : prepareOnce)(`static/${path}`)
    .catch(() => null);
  return file ? sdkFileResponse(ctx.req, file, !!released) : ctx.next();
});

export function sdkFileResponse(
  req: Request,
  file: SdkFile,
  released: boolean,
  isDev = IS_DEV,
): Response {
  const headers = new Headers({
    "access-control-allow-origin": "*",
    "cross-origin-resource-policy": "cross-origin",
    "cache-control": isDev
      ? "no-store"
      : released
      ? "public, max-age=31536000, immutable"
      : "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=86400",
    "content-type": "text/javascript; charset=utf-8",
    // Weak, because it's the same for every encoding.
    "etag": `W/${file.tag}`,
    "vary": "Accept-Encoding",
  });
  if (req.headers.get("if-none-match")?.includes(file.tag)) {
    return new Response(null, { status: 304, headers });
  }
  // The development server can't send compressed files.
  const encoding = isDev
    ? null
    : preferredCompressionEncoding(req.headers.get("accept-encoding"));
  if (encoding) headers.set("content-encoding", encoding);
  return new Response(
    req.method === "HEAD" ? null : file[encoding ?? "plain"],
    { headers },
  );
}
