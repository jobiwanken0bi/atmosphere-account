import { define } from "../utils.ts";
import { siteOrigin } from "../lib/env.ts";

const PUBLIC_SITE = `User-agent: *
Allow: /oauth/client-metadata.json
Allow: /oauth/jwks.json
Disallow: /oauth/
Disallow: /login/
Disallow: /signin
Disallow: /account
Disallow: /admin
`;
const NOTHING_HERE = "User-agent: *\nDisallow: /\n";

/** The login domain and the host's own address only repeat the site. */
export function robotsFor(url: URL, site = siteOrigin()): string {
  return url.host === new URL(site).host ? PUBLIC_SITE : NOTHING_HERE;
}

export const handler = define.handlers({
  GET: (ctx) =>
    new Response(robotsFor(ctx.url), {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    }),
});
