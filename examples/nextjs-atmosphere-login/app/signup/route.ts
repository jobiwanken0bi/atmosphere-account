import { atmosphere } from "../../lib/atmosphere";

export const dynamic = "force-dynamic";

/** The same as logging in, but it opens on making a new account. */
export function GET() {
  const { url, cookie } = atmosphere.start({ create: true });
  return new Response(null, {
    status: 302,
    headers: { location: url, "set-cookie": cookie, "cache-control": "no-store" },
  });
}
