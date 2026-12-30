/**
 * Ends this login and clears its cookie, or with `?everywhere=<did>` every login
 * that account has here. After the last one, the permission its host gave us is
 * deleted too, and the host is told.
 */
import { define } from "../../utils.ts";
import { proxyAppviewApiResponse } from "../../lib/appview-client.ts";
import {
  clearSessionCookie,
  destroyEverySession,
  destroySession,
} from "../../lib/session.ts";

async function handle(ctx: { req: Request; url: URL }): Promise<Response> {
  const proxied = await proxyAppviewApiResponse(ctx.url, ctx.req).catch(
    (err) => appviewUnavailable("oauth logout", err),
  );
  if (proxied) return proxied;

  const everywhere = ctx.url.searchParams.get("everywhere");
  if (everywhere === null) await destroySession(ctx.req);
  else if (!await destroyEverySession(ctx.req, everywhere)) {
    // Nothing was logged out, so don't look as if it was. This asks for a login
    // or shows whose account it is, and has the button to try again.
    return new Response(null, {
      status: 303,
      headers: { location: "/account" },
    });
  }
  const headers = new Headers({ location: "/" });
  headers.append("set-cookie", clearSessionCookie());
  return new Response(null, {
    status: 303,
    headers,
  });
}

export const handler = define.handlers({
  POST: handle,
  GET: () =>
    new Response("method not allowed", {
      status: 405,
      headers: { allow: "POST" },
    }),
});

function appviewUnavailable(scope: string, err: unknown): Response {
  console.error(`[appview] ${scope} proxy failed:`, err);
  return new Response("Signing out is temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}
