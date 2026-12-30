import { loginPickerOriginForRequest } from "../../../lib/atmosphere-origins.ts";
import { buildAtmosphereLoginUrl } from "../../../lib/atmosphere-login-sdk.ts";
import {
  buildExampleLoginState,
  exampleAtmosphereLoginCallbackUri,
  exampleAtmosphereLoginClientId,
} from "../../../lib/example-atproto-oauth.ts";
import { define } from "../../../utils.ts";

/** Where the example app's buttons link: remember a state, open the picker. */
export const handler = define.handlers({
  async GET(ctx) {
    const { state, cookie } = await buildExampleLoginState();
    return new Response(null, {
      status: 303,
      headers: {
        location: buildAtmosphereLoginUrl({
          atmosphereOrigin: loginPickerOriginForRequest(ctx.url),
          clientId: exampleAtmosphereLoginClientId(ctx.url.origin),
          returnUri: exampleAtmosphereLoginCallbackUri(ctx.url.origin),
          state,
          scope: "atproto",
          prompt: ctx.url.searchParams.has("create") ? "create" : undefined,
          signup: "host",
        }),
        "set-cookie": cookie,
        "cache-control": "no-store",
      },
    });
  },
});
