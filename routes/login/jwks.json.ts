import { define } from "../../utils.ts";
import {
  LOGIN_SELECTION_PUBLIC_JWK,
  OAUTH_KID,
  OAUTH_PUBLIC_JWK,
} from "../../lib/env.ts";
import { oauthJwksResponse } from "../../lib/oauth-public-jwks.ts";

/** The keys apps check login links with. */
export const handler = define.handlers({
  GET(): Response {
    return oauthJwksResponse(OAUTH_PUBLIC_JWK, {
      publicJwk: LOGIN_SELECTION_PUBLIC_JWK,
      clientKid: OAUTH_KID,
    });
  },
});
