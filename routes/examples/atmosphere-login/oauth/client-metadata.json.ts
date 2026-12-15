import { define } from "../../../../utils.ts";
import {
  EXAMPLE_ATPROTO_OAUTH_SCOPE,
  exampleAtprotoOAuthCallbackUri,
  exampleAtprotoOAuthClientId,
} from "../../../../lib/example-atproto-oauth.ts";
import { siteOrigin } from "../../../../lib/env.ts";

export const handler = define.handlers({
  GET(ctx): Response {
    const origin = ctx.url.origin;
    const clientId = exampleAtprotoOAuthClientId(origin);
    const body = {
      client_id: clientId,
      application_type: "web",
      client_name: "Login with Atmosphere reference app",
      // Bluesky requires the homepage to be a parent of the OAuth client ID.
      client_uri: new URL("/", origin).href,
      logo_uri: new URL("/app-icon.svg", origin).toString(),
      tos_uri: `${siteOrigin()}/terms`,
      policy_uri: `${siteOrigin()}/privacy`,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      redirect_uris: [exampleAtprotoOAuthCallbackUri(origin)],
      scope: EXAMPLE_ATPROTO_OAUTH_SCOPE,
      dpop_bound_access_tokens: true,
      token_endpoint_auth_method: "private_key_jwt",
      token_endpoint_auth_signing_alg: "ES256",
      jwks_uri: new URL("/oauth/jwks.json", origin).toString(),
    };
    return new Response(JSON.stringify(body, null, 2), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "access-control-allow-origin": "*",
      },
    });
  },
});
