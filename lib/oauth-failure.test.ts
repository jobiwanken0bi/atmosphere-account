import { assertEquals } from "jsr:@std/assert@1";
import {
  atHost,
  DatabaseUnavailableError,
  logOAuthFailure,
  oauthFailureReason,
  signInProblem,
} from "./oauth-failure.ts";

Deno.test("a failure gets a short reason without anyone's details", () => {
  const cases: [unknown, string, ReturnType<typeof signInProblem>][] = [
    [
      new Error("could not resolve handle: maya.example"),
      "handle_not_found",
      "handle",
    ],
    [
      new Error("handle domain did not resolve: maya.example"),
      "handle_not_found",
      "handle",
    ],
    [new Error("invalid handle: ???"), "handle_invalid", "handle"],
    [
      new Error(
        "handle maya.example does not match DID document for did:plc:x",
      ),
      "handle_mismatch",
      "handle",
    ],
    [new Error("PAR error: invalid_client"), "host_par_invalid_client", "host"],
    [new Error("PAR failed: HTTP 502"), "host_par_502", "host"],
    [new Error("token request failed: HTTP 500"), "host_token_500", "host"],
    [
      new Error("token error: invalid_grant"),
      "host_token_invalid_grant",
      "host",
    ],
    [new Error("invalid or expired state"), "link_expired", null],
    [new Error("OAuth callback browser mismatch"), "different_browser", null],
    [
      new Error("issuer mismatch: https://a.example vs https://b.example"),
      "host_mismatch",
      "host",
    ],
    [new DOMException("timed out", "TimeoutError"), "host_timeout", "host"],
    [
      new TypeError("error sending request for url (https://maya.example/)"),
      "host_unreachable",
      "host",
    ],
    [
      new Error("hostname has no public address, or has a private one"),
      "host_unsafe",
      "host",
    ],
    [
      new Error("pinned HTTPS request failed (Error)"),
      "host_unreachable",
      "host",
    ],
    [new DatabaseUnavailableError(), "database", "ours"],
    [
      new Error("OAUTH_PRIVATE_JWK could not be parsed as JSON: Unexpected x"),
      "not_configured",
      "ours",
    ],
    [
      new DOMException("invalid b64 coordinate", "DataError"),
      "not_configured",
      "ours",
    ],
    [new Error("eyJhbGciOi.secret for maya.example"), "unknown", null],
    ["not an error", "unknown", null],
  ];
  for (const [error, reason, problem] of cases) {
    assertEquals(oauthFailureReason(error), reason);
    assertEquals(signInProblem(error), problem);
  }
});

Deno.test("the log names the step, the reason and the host, and nothing else", () => {
  const lines: string[] = [];
  const warn = console.warn;
  console.warn = (line: string) => lines.push(line);
  try {
    const error = new Error("token error: invalid_grant");
    atHost(error, "https://pds.example/oauth/token?code=secret");
    logOAuthFailure("callback", error, { forApp: true });
    logOAuthFailure(
      "start",
      new Error("could not resolve handle: maya.example"),
    );
  } finally {
    console.warn = warn;
  }
  assertEquals(lines, [
    "[oauth] sign-in failed stage=callback reason=host_token_invalid_grant host=pds.example for_app=true",
    "[oauth] sign-in failed stage=start reason=handle_not_found",
  ]);
});
