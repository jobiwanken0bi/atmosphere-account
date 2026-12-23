/**
 * Gate every /admin/* route on the ADMIN_DIDS allowlist.
 *
 * Signed-out callers first use the contextual identity picker. Signed-in
 * non-admin callers see the same 404 we'd render for a truly missing path.
 * Admins confirm their account again once their login is half a day old.
 *
 * `/api/admin/*` lives under `/api`, not `/admin`, so it goes through
 * its own JSON-shaped gate (`requireAdminApi`).
 */
import { define } from "../../utils.ts";
import { adminLoginIsOld, isAdmin } from "../../lib/admin.ts";
import { proxyAppviewPageResponse } from "../../lib/appview-client.ts";
import {
  adminAuthorizationHref,
  adminReauthorizationHref,
} from "../../lib/oauth-entry-context.ts";

export const handler = define.middleware(async (ctx) => {
  const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
    (err) => appviewUnavailable("admin page", err),
  );
  if (proxied) return proxied;

  const user = ctx.state.user;
  if (!user) {
    const url = new URL(ctx.req.url);
    return new Response(null, {
      status: 303,
      headers: { location: adminAuthorizationHref(url) },
    });
  }
  if (!isAdmin(user.did)) {
    return new Response("not found", { status: 404 });
  }
  if (adminLoginIsOld(user)) {
    const url = new URL(ctx.req.url);
    return new Response(null, {
      status: 303,
      headers: { location: adminReauthorizationHref(url) },
    });
  }
  return ctx.next();
});

function appviewUnavailable(scope: string, err: unknown): Response {
  console.error(`[appview] ${scope} proxy failed:`, err);
  return new Response("Admin is temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}
