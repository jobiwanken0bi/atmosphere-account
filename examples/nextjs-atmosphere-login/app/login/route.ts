import { atmosphere } from "../../lib/atmosphere";

export const dynamic = "force-dynamic";

/** The button links here. Send the person off to choose an account. */
export function GET() {
  const { url, cookie } = atmosphere.start();
  return new Response(null, {
    status: 302,
    headers: { location: url, "set-cookie": cookie, "cache-control": "no-store" },
  });
}
