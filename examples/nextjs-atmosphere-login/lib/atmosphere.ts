import { createAtmosphereLogin } from "./atmosphere-login-server.js";
import { clientMetadata, returnUri } from "./oauth";

// Both addresses must match the ones you register.
export const atmosphere = createAtmosphereLogin({
  clientId: clientMetadata.client_id!,
  returnUri,
  signup: true, // startSignup() can ask a host for a new account
  // On more than one server (which includes most serverless hosting), add a
  // `replayStore` they all share, so no login can be used twice.
});
