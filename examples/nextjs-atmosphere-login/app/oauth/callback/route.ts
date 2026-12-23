import { finishOAuth, origin } from "../../../lib/oauth";

export const dynamic = "force-dynamic";

/** Their host sends them back here. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const loggedIn = await finishOAuth(searchParams).catch((error) => {
    console.warn("OAuth:", error);
    return false;
  });
  const location = loggedIn ? "/" : "/?login=failed";
  return Response.redirect(new URL(location, origin), 303);
}
