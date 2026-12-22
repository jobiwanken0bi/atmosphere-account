import { define } from "../utils.ts";
import { IS_DEV } from "./env.ts";

const LATEST = /^\/(atmosphere-login(?:-server)?\.js)$/;
const RELEASED = /^\/(sdk\/\d+\.\d+\.\d+\/atmosphere-login(?:-server)?\.js)$/;

/** The files can't change while we run, so each is read once. */
const files = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();

function readOnce(path: string): Promise<Uint8Array<ArrayBuffer>> {
  let file = files.get(path);
  if (!file) {
    file = Deno.readFile(path);
    files.set(path, file);
    file.catch(() => files.delete(path));
  }
  return file;
}

/** The files other websites load, or save, to offer Login with Atmosphere. */
export const sdkAssetMiddleware = define.middleware(async (ctx) => {
  if (ctx.req.method !== "GET" && ctx.req.method !== "HEAD") {
    return ctx.next();
  }
  const released = ctx.url.pathname.match(RELEASED)?.[1];
  const path = released ?? ctx.url.pathname.match(LATEST)?.[1];
  if (!path) return ctx.next();

  const file = await (IS_DEV
    ? Deno.readFile(`static/${path}`)
    : readOnce(`static/${path}`)).catch(() =>
      null
    );
  if (!file) return ctx.next();
  return new Response(ctx.req.method === "HEAD" ? null : file, {
    status: 200,
    headers: {
      "access-control-allow-origin": "*",
      "cache-control": IS_DEV
        ? "no-store"
        : released
        ? "public, max-age=31536000, immutable"
        : "public, max-age=300, s-maxage=3600, stale-if-error=86400",
      "content-type": "text/javascript; charset=utf-8",
    },
  });
});
