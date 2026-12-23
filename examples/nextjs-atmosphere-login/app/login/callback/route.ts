import { atmosphere } from "../../../lib/atmosphere";
import { startOAuth } from "../../../lib/oauth";

export const dynamic = "force-dynamic";

/** They're back. Check the answer, then sign them in with your own OAuth. */
export async function GET(request: Request) {
  const result = await atmosphere.finish(request);
  const headers = new Headers({ "cache-control": "no-store" });
  if (result.cookie) headers.append("set-cookie", result.cookie);

  if (!result.ok) {
    if (!result.cancelled) console.warn("Atmosphere login:", result.code);
    headers.set("location", result.cancelled ? "/" : "/?login=failed");
    return new Response(null, { status: 302, headers });
  }

  // They chose this account, but haven't proved that it's theirs. Your own
  // OAuth does that, so don't sign anyone in before it finishes.
  try {
    headers.set("location", String(await startOAuth(result.account)));
  } catch (error) {
    console.warn("OAuth:", error);
    headers.set("location", "/?login=failed");
  }
  return new Response(null, { status: 302, headers });
}
