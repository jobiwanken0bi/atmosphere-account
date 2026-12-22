import { define } from "../../utils.ts";
import { OAUTH_PUBLIC_JWK } from "../../lib/env.ts";
import { oauthJwksResponse } from "../../lib/oauth-public-jwks.ts";

/** The keys account hosts know us by. Login links are signed with another. */
export const handler = define.handlers({
  GET(): Response {
    return oauthJwksResponse(OAUTH_PUBLIC_JWK);
  },
});
