/**
 * Why a sign-in failed, in words that are safe to log. The errors themselves
 * can hold handles, tokens or keys, so only these short reasons ever leave.
 */
const REASONS: readonly (readonly [RegExp, string])[] = [
  [/^invalid or expired state/, "link_expired"],
  [/^OAuth callback browser mismatch/, "different_browser"],
  [/^OAuth callback client mismatch/, "different_site"],
  [/^invalid OAuth continuation binding/, "request_changed"],
  [/issuer/, "host_mismatch"],
  [/^sub mismatch/, "account_mismatch"],
  [/^created account is not authoritative/, "account_mismatch"],
  [/scope/i, "permission_mismatch"],
  [/^could not resolve handle|did not resolve/, "handle_not_found"],
  [/^(invalid|reserved|unsafe|conflicting DNS) handle/, "handle_invalid"],
  [/does not match DID document/, "handle_mismatch"],
  [/^(PLC directory|did:web) returned|^unsupported DID/, "identity_lookup"],
  [/^no atproto PDS|PDS endpoint/, "no_host"],
  [/^host(name)? (is|resolves|has)|^unsafe service endpoint/, "host_unsafe"],
  [/does not advertise OAuth account creation/, "host_no_signup"],
  [/DPoP nonce|^token response|^PAR response/, "host_bad_response"],
  [/JSON|metadata/, "host_bad_response"],
  [/^OAuth is not configured/, "not_configured"],
];

const HOST_ERROR =
  /^(PAR|token|revoke) (?:error: ([A-Za-z0-9_.:-]{1,64})|(?:request )?failed: HTTP (\d{3}))$/;

/** Reasons where the person has something to fix or wait for. */
export type SignInProblem = "handle" | "host" | null;

export function oauthFailureReason(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  if (error.name === "TimeoutError" || error.name === "AbortError") {
    return "host_timeout";
  }
  const refused = HOST_ERROR.exec(error.message);
  if (refused) {
    return `host_${refused[1].toLowerCase()}_${refused[2] ?? refused[3]}`;
  }
  const known = REASONS.find(([pattern]) => pattern.test(error.message));
  if (known) return known[1];
  // fetch() reports a host it couldn't reach as a TypeError.
  if (error instanceof TypeError) return "host_unreachable";
  return "unknown";
}

export function signInProblem(error: unknown): SignInProblem {
  const reason = oauthFailureReason(error);
  if (/^handle_/.test(reason) || reason === "no_host") return "handle";
  return /^host_/.test(reason) || reason === "identity_lookup" ? "host" : null;
}

const hosts = new WeakMap<Error, string>();

/** Remember which host an error came from, for the log. */
export function atHost(error: unknown, serviceUrl: string | undefined) {
  if (error instanceof Error && serviceUrl && !hosts.has(error)) {
    try {
      hosts.set(error, new URL(serviceUrl).hostname);
    } catch {
      // Not an address, so there's no host to name.
    }
  }
  return error;
}

export function logOAuthFailure(
  stage: "start" | "create" | "callback" | "finish" | "renew" | "revoke",
  error: unknown,
  details: { forApp?: boolean } = {},
): void {
  const host = error instanceof Error ? hosts.get(error) : undefined;
  const what = stage === "revoke"
    ? "host not told of log out"
    : "sign-in failed";
  console.warn(
    `[oauth] ${what} stage=${stage} reason=${oauthFailureReason(error)}${
      host ? ` host=${host}` : ""
    }${details.forApp === undefined ? "" : ` for_app=${details.forApp}`}`,
  );
}
