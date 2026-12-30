import { findPerson, origin, startOAuth } from "../../../lib/oauth";

export const dynamic = "force-dynamic";

/** Older browsers don't send the first header. */
const fromOwnPage = (headers: Headers) =>
  headers.has("sec-fetch-site")
    ? headers.get("sec-fetch-site") === "same-origin"
    : headers.get("referer")?.startsWith(`${origin}/`);

/** Skips the picker, so people can still log in when it's down. */
export async function GET(request: Request) {
  // Only from your own page, so no other site can choose the account.
  if (!fromOwnPage(request.headers)) {
    return Response.redirect(new URL("/", origin), 303);
  }
  const typed = new URL(request.url).searchParams.get("handle") ?? "";
  const url = await findPerson(typed).then(startOAuth).catch((error) => {
    console.warn("OAuth:", error);
    return new URL("/?login=failed", origin);
  });
  return Response.redirect(url, 303);
}
