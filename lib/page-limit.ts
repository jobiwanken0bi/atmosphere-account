import { define } from "../utils.ts";
import { checkProxyAwareRateLimit } from "./rate-limit.ts";
import { shouldBypassSessionForPublicMedia } from "./session.ts";

/**
 * A page takes a few thousandths of a second to draw, and there is one of us to
 * draw them all, logins included. So one address can't ask for them without
 * end. Whole offices and phone networks share an address, so this is far more
 * than people need. It can't stop a flood from thousands of addresses.
 */
export const pageLimitMiddleware = define.middleware(async (ctx) => {
  if (isntAPage(ctx.req.method, ctx.url.pathname)) return await ctx.next();
  const limit = await checkProxyAwareRateLimit(ctx.req, {
    scope: "pages",
    capacity: 300,
    refillMs: 10_000,
  });
  if (limit.ok) return await ctx.next();
  // Drawing a nicer one would be the work this is here to avoid.
  return new Response("Too many requests. Wait a few seconds, then reload.", {
    status: 429,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
      "retry-after": String(limit.retryAfter),
    },
  });
});

/** Servers ask for the first four, many from one address. A page can hold
 * dozens of pictures. Those that cost something have limits of their own. */
function isntAPage(method: string, pathname: string): boolean {
  return /^\/(oauth|login|examples)\/.*\.json$/.test(pathname) ||
    pathname.startsWith("/.well-known/") ||
    pathname.startsWith("/api/health") || pathname.startsWith("/api/login/") ||
    shouldBypassSessionForPublicMedia(method, pathname);
}
