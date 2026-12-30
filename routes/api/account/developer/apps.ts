import { define } from "../../../../utils.ts";
import { proxyAppviewApiResponse } from "../../../../lib/appview-client.ts";
import { listLoginAppsForOwner } from "../../../../lib/atmosphere-login.ts";
import { checkProxyAwareRateLimit } from "../../../../lib/rate-limit.ts";

export const handler = define.handlers({
  async GET(ctx) {
    const proxied = await proxyAppviewApiResponse(ctx.url, ctx.req).catch(
      (err) => {
        console.error("[appview] developer apps API proxy failed:", err);
        return json({ error: "appview_unavailable" }, 503);
      },
    );
    if (proxied) return proxied;

    const user = ctx.state.user;
    if (!user) {
      return json({ apps: [] }, 200);
    }
    const limited = await checkProxyAwareRateLimit(ctx.req, {
      scope: "developer-apps-api",
      account: user.did,
      capacity: 60,
      refillMs: 60_000,
    });
    if (!limited.ok) return json({ error: "rate_limited" }, 429);
    const apps = await listLoginAppsForOwner(user.did).catch(() => []);
    return json({
      apps: apps.map((app) => ({
        clientId: app.clientId,
        appName: app.appName,
        appUri: app.appUri,
        logoUri: app.logoUri,
        allowedReturnUris: app.allowedReturnUris,
        status: app.status,
        reviewStatus: app.reviewStatus,
      })),
    });
  },
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
