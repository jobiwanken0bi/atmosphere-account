import { selectionSigner } from "./atmosphere-login.ts";
import {
  IS_DEV,
  LOGIN_SELECTION_KID,
  LOGIN_SELECTION_PRIVATE_JWK,
  LOGIN_SELECTION_PUBLIC_JWK,
  OAUTH_KID,
  OAUTH_PREVIOUS_KID,
  OAUTH_PREVIOUS_PRIVATE_JWK,
  OAUTH_PRIVATE_JWK,
  OAUTH_PUBLIC_JWK,
  sessionSecret,
} from "./env.ts";
import {
  loadSigningKey,
  type PublicJsonWebKey,
  signEs256,
  verifyEs256,
} from "./jose.ts";
import {
  loginSelectionPublicJwks,
  oauthPublicJwks,
} from "./oauth-public-jwks.ts";
import { seal } from "./secret-storage.ts";

export type LoginProblem =
  | "login_secrets_invalid"
  | "login_selection_key_incomplete"
  | "login_selection_key_invalid"
  | "oauth_key_invalid"
  | "oauth_previous_key_invalid";

let checked: Promise<LoginProblem | null> | undefined;

/**
 * Would apps and hosts accept the logins this copy signs? A key that doesn't
 * match the one we publish looks fine from here while every login fails.
 * Settings can't change while we run, so once is enough.
 */
export function loginProblem(): Promise<LoginProblem | null> {
  return checked ??= findLoginProblem().then((problem) => {
    if (problem) console.error(`[login] self-check failed reason=${problem}`);
    return problem;
  });
}

async function findLoginProblem(): Promise<LoginProblem | null> {
  try {
    sessionSecret();
    await seal("self-check", null);
  } catch {
    return "login_secrets_invalid";
  }
  // The public half goes out alone first when a key is new, so that's fine.
  if (
    (LOGIN_SELECTION_PRIVATE_JWK || LOGIN_SELECTION_KID) &&
    !(LOGIN_SELECTION_PRIVATE_JWK && LOGIN_SELECTION_KID &&
      LOGIN_SELECTION_PUBLIC_JWK)
  ) return "login_selection_key_incomplete";

  if (!OAUTH_PRIVATE_JWK || !OAUTH_KID) {
    // Logging in is optional on a developer's own computer.
    return IS_DEV ? null : "oauth_key_invalid";
  }
  const hostKeys = () => oauthPublicJwks(OAUTH_PUBLIC_JWK ?? "").keys;
  const hostsAccept = await signsAsPublished(
    { varName: "OAUTH_PRIVATE_JWK", jwk: OAUTH_PRIVATE_JWK, kid: OAUTH_KID },
    hostKeys,
  );
  if (!hostsAccept) return "oauth_key_invalid";
  // A login renewed with the wrong key is refused by its host, and then gone.
  if (OAUTH_PREVIOUS_PRIVATE_JWK || OAUTH_PREVIOUS_KID) {
    const previousAccepted = !!OAUTH_PREVIOUS_PRIVATE_JWK &&
      !!OAUTH_PREVIOUS_KID &&
      await signsAsPublished({
        varName: "OAUTH_PREVIOUS_PRIVATE_JWK",
        jwk: OAUTH_PREVIOUS_PRIVATE_JWK,
        kid: OAUTH_PREVIOUS_KID,
      }, hostKeys);
    if (!previousAccepted) return "oauth_previous_key_invalid";
  }
  const appsAccept = await signsAsPublished(
    selectionSigner()!,
    () =>
      loginSelectionPublicJwks(
        OAUTH_PUBLIC_JWK,
        LOGIN_SELECTION_PUBLIC_JWK,
        OAUTH_KID,
      ).keys,
  );
  return appsAccept ? null : "login_selection_key_invalid";
}

async function signsAsPublished(
  signer: {
    varName: Parameters<typeof loadSigningKey>[0];
    jwk: string;
    kid: string;
  },
  published: () => PublicJsonWebKey[],
): Promise<boolean> {
  try {
    const token = await signEs256({
      header: { typ: "atmosphere-login+jwt", kid: signer.kid },
      payload: {},
      privateKey: await loadSigningKey(signer.varName, signer.jwk),
    });
    // Apps and hosts find the key by its ID.
    const key = published().find((key) => key.kid === signer.kid);
    return !!key && await verifyEs256(token, key) !== null;
  } catch {
    return false;
  }
}
