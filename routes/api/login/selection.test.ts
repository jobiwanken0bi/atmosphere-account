import type { AtmosphereSelectionClaims } from "../../../lib/atmosphere-login-sdk.ts";
import type { LoginApp } from "../../../lib/atmosphere-login.ts";
import { checkProxyAwareRateLimit } from "../../../lib/rate-limit.ts";
import {
  canAppVerifySelection,
  canOriginReadSelectionVerification,
  handler,
  hasCompleteSelectionBinding,
  selectionCorsHeaders,
  verifySelectionBinding,
} from "./selection.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}, got ${String(actual)}`);
  }
}

function claims(
  overrides: Partial<AtmosphereSelectionClaims> = {},
): AtmosphereSelectionClaims {
  return {
    iss: "https://atmosphereaccount.com",
    aud: "https://app.example.com/oauth/client-metadata.json",
    sub: "did:plc:account",
    handle: "account.example.com",
    return_uri: "https://app.example.com/auth/atmosphere/selected",
    state: "state-123",
    app_name: "Example App",
    iat: 1_700_000_000,
    exp: 1_700_000_300,
    jti: "selection-token-id",
    ...overrides,
  };
}

function app(overrides: Partial<LoginApp> = {}): LoginApp {
  return {
    clientId: "https://app.example.com/oauth/client-metadata.json",
    appName: "Example App",
    appUri: "https://app.example.com",
    logoUri: "https://app.example.com/icon.png",
    appDid: "did:plc:owner",
    appProfileUri: "at://did:plc:owner/app.profile/example",
    appProfileSlug: "example",
    linkStatus: "linked",
    identityAvailable: true,
    loginAvailability: "available",
    allowedReturnUris: [
      "https://app.example.com/auth/atmosphere/selected",
    ],
    allowedOrigins: [],
    status: "trusted",
    reviewStatus: "approved",
    reviewRequestedAt: null,
    reviewNotes: null,
    reviewDecisionAt: null,
    reviewDecisionBy: null,
    reviewDecisionReason: null,
    reviewRevision: "review-1",
    environmentRevision: "environment-1",
    contactDid: "did:plc:owner",
    preferredAccountHost: null,
    registered: true,
    ...overrides,
  };
}

Deno.test("verifySelectionBinding accepts matching expected values", () => {
  assertEquals(
    verifySelectionBinding(claims(), {
      token: "token",
      expectedIssuer: "https://atmosphereaccount.com",
      expectedClientId: "https://app.example.com/oauth/client-metadata.json",
      expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
      expectedState: "state-123",
    }),
    null,
  );
});

Deno.test("selection verification requires every caller-retained binding", () => {
  const complete = {
    token: "token",
    expectedIssuer: "https://atmosphereaccount.com",
    expectedClientId: "https://app.example.com/oauth/client-metadata.json",
    expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
    expectedState: "state-123",
  };
  assertEquals(hasCompleteSelectionBinding(complete), true);
  assertEquals(
    hasCompleteSelectionBinding({ ...complete, expectedState: null }),
    false,
  );
});

Deno.test("verifySelectionBinding ignores return URI fragments", () => {
  assertEquals(
    verifySelectionBinding(
      claims({
        return_uri: "https://app.example.com/auth/atmosphere/selected#ignored",
      }),
      {
        token: "token",
        expectedIssuer: null,
        expectedClientId: null,
        expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
        expectedState: null,
      },
    ),
    null,
  );
});

Deno.test("verifySelectionBinding reports the first binding mismatch", () => {
  assertEquals(
    verifySelectionBinding(claims(), {
      token: "token",
      expectedIssuer: "https://other.atmosphere.example",
      expectedClientId: "https://other.example.com/client.json",
      expectedReturnUri: "https://app.example.com/other",
      expectedState: "other-state",
    }),
    "issuer mismatch",
  );
});

Deno.test("a client ID can be written with or without its slash", () => {
  const aud = "http://localhost/?redirect_uri=http%3A%2F%2F127.0.0.1%2Fcb";
  assertEquals(
    verifySelectionBinding(claims({ aud }), {
      token: "token",
      expectedIssuer: null,
      expectedClientId: aud.replace("localhost/", "localhost"),
      expectedReturnUri: null,
      expectedState: null,
    }),
    null,
  );
});

Deno.test("verifySelectionBinding reports audience mismatch after issuer matches", () => {
  assertEquals(
    verifySelectionBinding(claims(), {
      token: "token",
      expectedIssuer: "https://atmosphereaccount.com",
      expectedClientId: "https://other.example.com/client.json",
      expectedReturnUri: "https://app.example.com/other",
      expectedState: "other-state",
    }),
    "audience mismatch",
  );
});

Deno.test("verifySelectionBinding reports return URI mismatch", () => {
  assertEquals(
    verifySelectionBinding(claims(), {
      token: "token",
      expectedIssuer: null,
      expectedClientId: null,
      expectedReturnUri: "https://app.example.com/other",
      expectedState: null,
    }),
    "return URI mismatch",
  );
});

Deno.test("verifySelectionBinding treats malformed expected return URIs as mismatches", () => {
  assertEquals(
    verifySelectionBinding(claims(), {
      token: "token",
      expectedIssuer: null,
      expectedClientId: null,
      expectedReturnUri: "not a url",
      expectedState: null,
    }),
    "return URI mismatch",
  );
});

Deno.test("verifySelectionBinding treats malformed token return URIs as mismatches", () => {
  assertEquals(
    verifySelectionBinding(claims({ return_uri: "not a url" }), {
      token: "token",
      expectedIssuer: null,
      expectedClientId: null,
      expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
      expectedState: null,
    }),
    "return URI mismatch",
  );
});

Deno.test("selection verifier CORS allows a registered app return origin", () => {
  assertEquals(
    canOriginReadSelectionVerification(
      "https://app.example.com",
      {
        token: "token",
        expectedIssuer: null,
        expectedClientId: "https://app.example.com/oauth/client-metadata.json",
        expectedReturnUri:
          "https://app.example.com/auth/atmosphere/selected#ignored",
        expectedState: "state-123",
      },
      app(),
    ),
    true,
  );
});

Deno.test("selection verifier CORS rejects sibling origins and unregistered production apps", () => {
  const input = {
    token: "token",
    expectedIssuer: null,
    expectedClientId: "https://app.example.com/oauth/client-metadata.json",
    expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
    expectedState: "state-123",
  };
  assertEquals(
    canOriginReadSelectionVerification(
      "https://evil.example.com",
      input,
      app(),
    ),
    false,
  );
  assertEquals(
    canOriginReadSelectionVerification(
      "https://app.example.com",
      input,
      null,
    ),
    false,
  );
});

Deno.test("selection verifier CORS rejects blocked apps", () => {
  assertEquals(
    canOriginReadSelectionVerification(
      "https://app.example.com",
      {
        token: "token",
        expectedIssuer: null,
        expectedClientId: "https://app.example.com/oauth/client-metadata.json",
        expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
        expectedState: "state-123",
      },
      app({ status: "blocked" }),
    ),
    false,
  );
});

Deno.test("selection verifier CORS rejects orphaned app registrations", () => {
  assertEquals(
    canOriginReadSelectionVerification(
      "https://app.example.com",
      {
        token: "token",
        expectedIssuer: "https://atmosphereaccount.com",
        expectedClientId: "https://app.example.com/oauth/client-metadata.json",
        expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
        expectedState: "state-123",
      },
      app({ identityAvailable: false, appProfileSlug: null }),
    ),
    false,
  );
});

Deno.test("selection verifier CORS rejects moderator-suspended app profiles", () => {
  assertEquals(
    canOriginReadSelectionVerification(
      "https://app.example.com",
      {
        token: "token",
        expectedIssuer: "https://atmosphereaccount.com",
        expectedClientId: "https://app.example.com/oauth/client-metadata.json",
        expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
        expectedState: "state-123",
      },
      app({ loginAvailability: "moderated" }),
    ),
    false,
  );
});

Deno.test("server-side selection verification rejects moderator-suspended app profiles", () => {
  const input = {
    token: "token",
    expectedIssuer: "https://atmosphereaccount.com",
    expectedClientId: "https://app.example.com/oauth/client-metadata.json",
    expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
    expectedState: "state-123",
  };
  assertEquals(canAppVerifySelection(input, app()), true);
  assertEquals(
    canAppVerifySelection(input, app({ loginAvailability: "taken_down" })),
    false,
  );
});

Deno.test("selection verifier CORS permits loopback-only unregistered dev apps", () => {
  assertEquals(
    canOriginReadSelectionVerification(
      "http://127.0.0.1:5173",
      {
        token: "token",
        expectedIssuer: null,
        expectedClientId:
          "http://localhost/?redirect_uri=http%3A%2F%2F127.0.0.1%3A5173%2Fcallback",
        expectedReturnUri: "http://127.0.0.1:5173/callback",
        expectedState: "state-123",
      },
      null,
    ),
    true,
  );
});

Deno.test("selectionCorsHeaders reflects only allowed actual request origins", async () => {
  const req = new Request(
    "https://login.atmosphereaccount.com/api/login/selection",
    {
      method: "POST",
      headers: { origin: "https://app.example.com" },
    },
  );
  const headers = await selectionCorsHeaders(req, {
    token: "token",
    expectedIssuer: null,
    expectedClientId: "https://app.example.com/oauth/client-metadata.json",
    expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
    expectedState: "state-123",
  }, {
    getLoginApp: () => Promise.resolve(app()),
  });
  assertEquals(
    headers.get("access-control-allow-origin"),
    "https://app.example.com",
  );
  assertEquals(headers.get("vary"), "origin");
});

Deno.test("selectionCorsHeaders does not expose actual responses to mismatched origins", async () => {
  const req = new Request(
    "https://login.atmosphereaccount.com/api/login/selection",
    {
      method: "POST",
      headers: { origin: "https://evil.example.com" },
    },
  );
  const headers = await selectionCorsHeaders(req, {
    token: "token",
    expectedIssuer: null,
    expectedClientId: "https://app.example.com/oauth/client-metadata.json",
    expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
    expectedState: "state-123",
  }, {
    getLoginApp: () => Promise.resolve(app()),
  });
  assertEquals(headers.get("access-control-allow-origin"), null);
  assertEquals(headers.get("vary"), "origin");
});

Deno.test("hosted local selection verification requires allowed callback and exact CORS origin", async () => {
  const input = {
    token: "token",
    expectedIssuer: null,
    expectedState: "state",
    expectedClientId: "http://localhost/?redirect_uri=" +
      encodeURIComponent("http://127.0.0.1/selected"),
    expectedReturnUri: "http://127.0.0.1:5173/selected",
  };
  assertEquals(canAppVerifySelection(input, null), true);
  assertEquals(
    canOriginReadSelectionVerification("http://127.0.0.1:5173", input, null),
    true,
  );
  assertEquals(
    canOriginReadSelectionVerification("http://127.0.0.1:5174", input, null),
    false,
  );
  assertEquals(
    canOriginReadSelectionVerification("http://localhost:5173", input, null),
    false,
  );
  assertEquals(
    canAppVerifySelection({
      ...input,
      expectedReturnUri: "http://localhost/anything",
    }, null),
    false,
  );
  assertEquals(
    canAppVerifySelection({
      ...input,
      expectedReturnUri: "http://127.0.0.1:5173/other",
    }, null),
    false,
  );
  const headers = await selectionCorsHeaders(
    new Request("https://login.atmosphereaccount.com/api/login/selection", {
      method: "POST",
      headers: { origin: "http://127.0.0.1:5173" },
    }),
    input,
    { getLoginApp: () => Promise.resolve(null) },
  );
  assertEquals(
    headers.get("access-control-allow-origin"),
    "http://127.0.0.1:5173",
  );
  const registered = app({
    clientId: input.expectedClientId,
    status: "development",
    allowedReturnUris: [input.expectedReturnUri],
  });
  assertEquals(canAppVerifySelection(input, registered), true);
  assertEquals(
    canAppVerifySelection({
      ...input,
      expectedReturnUri: "http://127.0.0.1:5174/selected",
    }, registered),
    false,
  );
  assertEquals(
    canAppVerifySelection(input, { ...registered, status: "blocked" }),
    false,
  );
});

Deno.test("a flood is turned away before anything is read", async () => {
  const url = new URL(
    "https://login.atmosphereaccount.com/api/login/selection",
  );
  const req = new Request(url, {
    method: "POST",
    headers: { origin: "https://app.example.com" },
    body: "{}",
  });
  let allowed = 0;
  // A clock that's ahead, so nothing is given back before the real request.
  const now = Date.now() + 60_000;
  while (
    (await checkProxyAwareRateLimit(req, {
      scope: "login-selection-flood",
      capacity: 5_000,
      refillMs: 10_000,
      now,
    })).ok
  ) allowed++;
  assertEquals(allowed, 5_000);
  const response = await (handler as unknown as {
    POST: (ctx: { req: Request; url: URL }) => Promise<Response>;
  }).POST({ req, url });
  assertEquals(response.status, 429);
  assertEquals(req.bodyUsed, false);
  assertEquals(response.headers.get("retry-after"), "10");
  assertEquals(
    response.headers.get("access-control-allow-origin"),
    "https://app.example.com",
  );
  assertEquals(
    await response.text(),
    '{"active":false,"bound":false,"error":"rate_limited"}',
  );
});
