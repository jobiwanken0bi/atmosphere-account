/** Redirect legacy account-type bookmarks and in-flight callbacks to account settings. */
import { define } from "../../utils.ts";
import { proxyAppviewPageResponse } from "../../lib/appview-client.ts";
import {
  getEffectiveAccountType,
  setAppUserType,
} from "../../lib/account-types.ts";
import { isSafeRelativePath } from "../../lib/security.ts";

export const handler = define.handlers({
  async GET(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      (err) => appviewUnavailable("account type redirect", err),
    );
    if (proxied) return proxied;

    const user = ctx.state.user;
    if (!user) {
      return new Response(null, {
        status: 303,
        headers: { location: "/signin?next=/account" },
      });
    }

    const rawNext = ctx.url.searchParams.get("next");
    const next = rawNext && isSafeRelativePath(rawNext) ? rawNext : null;

    let accountType = await getEffectiveAccountType(user.did).catch(() => null);
    /**
     * Legacy DIDs that signed in before the auto-classification rollout
     * may still be untyped. Default them to user, matching the new
     * sign-in flow's default, and route them to their dashboard.
     */
    if (accountType == null) {
      await setAppUserType({
        did: user.did,
        handle: user.handle,
        accountType: "user",
      }).catch(() => {});
      accountType = "user";
    }

    return new Response(null, {
      status: 303,
      headers: {
        location: next ??
          (accountType === "project" ? "/account/developer/apps" : "/account"),
      },
    });
  },
});

function appviewUnavailable(scope: string, err: unknown): Response {
  console.error(`[appview] ${scope} proxy failed:`, err);
  return new Response("Account setup is temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}
