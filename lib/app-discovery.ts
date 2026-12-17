/** Public discovery belongs to ATStore. Never relay query strings, session
 * details, form bodies or fragments from an old management or login link. */
export const ATSTORE_URL = "https://atstore.fyi/";

export function retiredAppRoute(
  method: string,
  pathname: string,
): Response | null {
  // Retired APIs must never follow a redirect or reach an older AppView
  // during a rolling release. Keep host, avatar and developer APIs local.
  if (
    /^\/api\/(?:apps|appview\/apps|registry\/(?:profile|reviews|search|prefill|featured)|admin\/(?:app-directory|featured|reviews|review-reports|reports))(?:\/|$)/
      .test(pathname)
  ) {
    return Response.json({ error: "app_directory_retired" }, {
      status: 410,
      headers: { "cache-control": "no-store" },
    });
  }
  if (pathname === "/account/reviews" || pathname === "/account/reviews/") {
    return new Response(null, {
      status: 303,
      headers: { location: "/account", "cache-control": "no-store" },
    });
  }
  const replacement = retiredConnectionPage(pathname);
  if (replacement) {
    if (method !== "GET" && method !== "HEAD") {
      return new Response(null, { status: 410 });
    }
    return new Response(null, {
      status: 303,
      headers: { location: replacement, "cache-control": "no-store" },
    });
  }
  if (!/^\/(?:apps|explore)(?:\/|$)/.test(pathname)) return null;
  if (method !== "GET" && method !== "HEAD") {
    return new Response(null, { status: 410 });
  }
  return new Response(null, {
    status: 302,
    headers: {
      location: ATSTORE_URL + "#",
      "referrer-policy": "no-referrer",
      "cache-control": "no-store",
    },
  });
}

/** Apps are no longer connected to account hosts here. Send each old page to
 * the one that still manages what it showed. */
function retiredConnectionPage(pathname: string): string | null {
  const manage = pathname.match(/^(\/hosts\/[^/]+\/manage)\/apps\/?$/);
  if (manage) return manage[1];
  return /^\/(?:relationships\/confirm|account\/(?:apps-hosts|products))\/?$/
      .test(pathname)
    ? "/account"
    : null;
}
