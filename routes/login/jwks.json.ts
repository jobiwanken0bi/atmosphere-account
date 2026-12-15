import { define } from "../../utils.ts";
import { OAUTH_PUBLIC_JWK } from "../../lib/env.ts";
import { oauthJwksResponse } from "../../lib/oauth-public-jwks.ts";

export const handler = define.handlers({
  GET(): Response {
    return oauthJwksResponse(OAUTH_PUBLIC_JWK);
  },
});
