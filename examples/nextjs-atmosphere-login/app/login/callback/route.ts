import { atmosphere } from "../../../lib/atmosphere";
import { startOAuth, startSignup } from "../../../lib/oauth";

export const dynamic = "force-dynamic";

/** They're back. Check the answer, then sign them in with your own OAuth. */
export async function GET(request: Request) {
  const result = await atmosphere.finish(request);
  const headers = new Headers({ "cache-control": "no-store" });
  if (result.cookie) headers.append("set-cookie", result.cookie);

  // `=== false`, so this also builds in a project without strict types.
  if (result.ok === false) {
    if (!result.cancelled) console.warn("Atmosphere login:", result.code);
    headers.set("location", result.cancelled ? "/" : "/?login=failed");
    return new Response(null, { status: 302, headers });
  }

  // They chose this account, but haven't proved that it's theirs. Your own
  // OAuth does that, so don't sign anyone in before it finishes. Or they want a
  // new one, at the host they chose.
  try {
    const url = result.signupHost
      ? await startSignup(result.signupHost)
      : await startOAuth(result.account);
    headers.set("location", String(url));
  } catch (error) {
    console.warn("OAuth:", error);
    headers.set("location", "/?login=failed");
  }
  return new Response(null, { status: 302, headers });
}
