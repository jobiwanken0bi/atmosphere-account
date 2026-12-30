import { logOut, origin } from "../../lib/oauth";

export async function POST() {
  await logOut();
  return Response.redirect(new URL("/", origin), 303);
}
