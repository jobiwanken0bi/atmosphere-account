import { getOAuth } from "../../../lib/oauth";

export const dynamic = "force-dynamic";

/** The public half of your key. */
export const GET = async () => Response.json((await getOAuth()).jwks);
