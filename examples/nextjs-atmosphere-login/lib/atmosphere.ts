import { createAtmosphereLogin } from "./atmosphere-login-server.js";

// Both addresses must match the ones you registered.
export const atmosphere = createAtmosphereLogin({
  clientId: "https://app.example/oauth/client-metadata.json",
  returnUri: "https://app.example/login/callback",
  // On more than one server (which includes most serverless hosting), add a
  // `replayStore` they all share, so no login can be used twice.
});
