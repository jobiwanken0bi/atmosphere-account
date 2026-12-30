import { clientMetadata } from "../../../lib/oauth";

/** Hosts read this to learn about your app. Its address is your client ID. */
export const GET = () => Response.json(clientMetadata);
