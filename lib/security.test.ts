import {
  applyReleaseProvenanceHeadersForTest,
  applySecurityHeadersForTest,
  csrfExpectedOriginForTest,
  isCrossOriginReadonlyRequest,
  isCsrfSafeMarkedLoginStartRequest,
  isPrivateNetworkHostname,
  isPrivateNetworkUrl,
  isSafeRelativePath,
  isSameOriginUnsafeRequest,
  readFormDataRequestWithLimit,
  readJsonRequestWithLimit,
  readResponseTextWithLimit,
  requestBodyTooLarge,
  RequestBodyTooLargeError,
  requestHasAccountStateForTest,
} from "./security.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}, got ${String(actual)}`);
  }
}

Deno.test("a page that hides its address can still post to its own site", () => {
  const post = (site?: string) =>
    isSameOriginUnsafeRequest(
      new Request("https://login.atmosphereaccount.com/oauth/forget", {
        method: "POST",
        headers: {
          origin: "null",
          cookie: "atmo_accounts=saved",
          ...(site ? { "sec-fetch-site": site } : {}),
        },
      }),
      "https://login.atmosphereaccount.com",
    );
  assertEquals(post("same-origin"), true);
  for (const site of ["same-site", "cross-site", "none", undefined]) {
    assertEquals(post(site), false);
  }
});

Deno.test("CSRF rejects cross-site unsafe requests by default", () => {
  const req = new Request(
    "https://atmosphereaccount.com/api/account/microblog-viewer",
    {
      method: "POST",
      headers: { origin: "https://evil.example" },
    },
  );
  assertEquals(
    isSameOriginUnsafeRequest(req, "https://atmosphereaccount.com"),
    false,
  );
});

Deno.test("CSRF uses the trusted public origin for appview-proxied requests", () => {
  const appviewUrl = new URL(
    "https://web-production-001c9.up.railway.app/account",
  );
  const forwarded = new Headers({
    origin: "https://atmosphereaccount.com",
    "x-atmosphere-public-origin": "https://atmosphereaccount.com",
  });
  const expectedOrigin = csrfExpectedOriginForTest(appviewUrl, forwarded);
  const sameOriginWrite = new Request(appviewUrl, {
    method: "POST",
    headers: forwarded,
  });
  const crossSiteWrite = new Request(appviewUrl, {
    method: "POST",
    headers: {
      origin: "https://evil.example",
      "x-atmosphere-public-origin": "https://atmosphereaccount.com",
    },
  });

  assertEquals(expectedOrigin, "https://atmosphereaccount.com");
  assertEquals(
    isSameOriginUnsafeRequest(sameOriginWrite, expectedOrigin),
    true,
  );
  assertEquals(
    isSameOriginUnsafeRequest(crossSiteWrite, expectedOrigin),
    false,
  );
});

Deno.test("Atmosphere Login selection verification is the only cross-origin POST exemption", () => {
  const req = new Request(
    "https://atmosphereaccount.com/api/login/selection",
    {
      method: "POST",
      headers: { origin: "https://app.example" },
    },
  );
  assertEquals(
    isCrossOriginReadonlyRequest(req, "/api/login/selection"),
    true,
  );
  assertEquals(
    isCrossOriginReadonlyRequest(req, "/api/account/microblog-viewer"),
    false,
  );
});

Deno.test("CSRF accepts a marked login fetch when embedded browsers omit provenance", () => {
  const req = new Request("https://atmosphereaccount.com/oauth/login", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "multipart/form-data; boundary=embedded-browser",
      cookie: "atmo_oauth_flow=existing",
      "x-atmosphere-login": "1",
    },
  });
  assertEquals(
    isSameOriginUnsafeRequest(req, "https://atmosphereaccount.com"),
    false,
  );
  assertEquals(
    isCsrfSafeMarkedLoginStartRequest(req, "/oauth/login"),
    true,
  );
});

Deno.test("marked login fallback never overrides explicit cross-site evidence", () => {
  const evidenceHeaders: Array<Record<string, string>> = [
    { origin: "https://evil.example" },
    { referer: "https://evil.example/form" },
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
  ];
  for (const evidence of evidenceHeaders) {
    const req = new Request("https://atmosphereaccount.com/oauth/login", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "multipart/form-data; boundary=cross-site",
        cookie: "atmo_oauth_flow=existing",
        "x-atmosphere-login": "1",
        ...evidence,
      },
    });
    assertEquals(
      isCsrfSafeMarkedLoginStartRequest(req, "/oauth/login"),
      false,
    );
  }
});

Deno.test("marked login fallback requires the exact enhanced form shape", () => {
  const request = (
    pathname: string,
    overrides: Record<string, string> = {},
    method = "POST",
  ) =>
    new Request(`https://atmosphereaccount.com${pathname}`, {
      method,
      headers: {
        accept: "application/json",
        "content-type": "multipart/form-data; boundary=login-form",
        "x-atmosphere-login": "1",
        ...overrides,
      },
    });

  assertEquals(
    isCsrfSafeMarkedLoginStartRequest(
      request("/oauth/login", { "x-atmosphere-login": "0" }),
      "/oauth/login",
    ),
    false,
  );
  assertEquals(
    isCsrfSafeMarkedLoginStartRequest(
      request("/oauth/login", { accept: "" }),
      "/oauth/login",
    ),
    false,
  );
  assertEquals(
    isCsrfSafeMarkedLoginStartRequest(
      request("/oauth/login", { "content-type": "" }),
      "/oauth/login",
    ),
    false,
  );
  assertEquals(
    isCsrfSafeMarkedLoginStartRequest(
      request("/oauth/login", {
        "content-type": "application/x-www-form-urlencoded",
      }),
      "/oauth/login",
    ),
    false,
  );
  assertEquals(
    isCsrfSafeMarkedLoginStartRequest(
      request("/oauth/login", {}, "GET"),
      "/oauth/login",
    ),
    false,
  );
});

Deno.test("safe relative paths reject ambiguous redirects", () => {
  assertEquals(isSafeRelativePath("/account"), true);
  assertEquals(isSafeRelativePath("//evil.example"), false);
  assertEquals(isSafeRelativePath("/\\evil.example"), false);
  assertEquals(isSafeRelativePath("/account\nx"), false);
  assertEquals(isSafeRelativePath("https://evil.example"), false);
  // These start with one slash, but tidy up into another site's address.
  for (
    const path of [
      "/.//evil.example",
      "/./\\evil.example",
      "/x/..//evil.example",
      "/x/%2e%2e//evil.example",
    ]
  ) {
    assertEquals(isSafeRelativePath(path), false);
  }
  assertEquals(isSafeRelativePath("/apps/a?next=//b#c"), true);
});

Deno.test("a link can't send someone on to a login it chose for them", () => {
  for (
    const path of [
      "/oauth/login?handle=stranger.example",
      "/oauth",
      "/x/../oauth/login",
      "/./oauth/login",
      "/a/%2e%2e/oauth/login",
      "/oauth//login",
    ]
  ) assertEquals(isSafeRelativePath(path), false);
  assertEquals(isSafeRelativePath("/hosts/oauth.example"), true);
  assertEquals(isSafeRelativePath("/hosts/100%"), true);
  assertEquals(
    isSafeRelativePath(
      "/login/select?client_id=https%3A%2F%2Fa.example%2Foauth",
    ),
    true,
  );
});

Deno.test("private network URL detection covers common IP literal forms", () => {
  assertEquals(isPrivateNetworkUrl("https://example.com"), false);
  assertEquals(
    isPrivateNetworkUrl("http://example.com", { allowHttp: true }),
    false,
  );
  assertEquals(isPrivateNetworkUrl("http://example.com"), true);
  assertEquals(isPrivateNetworkUrl("https://localhost"), true);
  assertEquals(isPrivateNetworkUrl("https://127.0.0.1"), true);
  assertEquals(isPrivateNetworkUrl("https://10.0.0.5"), true);
  assertEquals(isPrivateNetworkUrl("https://172.20.0.5"), true);
  assertEquals(isPrivateNetworkUrl("https://192.168.1.5"), true);
  assertEquals(isPrivateNetworkUrl("https://[::1]"), true);
  assertEquals(isPrivateNetworkUrl("https://[fd00::1]"), true);
});

Deno.test("request body size checks use content-length before parsing", () => {
  const req = new Request("https://atmosphereaccount.com/login/select", {
    method: "POST",
    headers: { "content-length": "9000" },
  });
  assertEquals(requestBodyTooLarge(req, 8192), true);
  assertEquals(requestBodyTooLarge(req, 10000), false);
});

Deno.test("bounded response reader rejects oversized responses", async () => {
  const ok = await readResponseTextWithLimit(
    new Response("small"),
    10,
  );
  assertEquals(ok.ok, true);

  const tooLarge = await readResponseTextWithLimit(
    new Response("large response"),
    4,
  );
  assertEquals(tooLarge.ok, false);
});

Deno.test("bounded JSON reader rejects oversized streamed requests", async () => {
  const request = new Request(
    "https://atmosphereaccount.com/api/account/type",
    {
      method: "POST",
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"value":"'));
          controller.enqueue(new TextEncoder().encode("too-large"));
          controller.enqueue(new TextEncoder().encode('"}'));
          controller.close();
        },
      }),
    },
  );
  let tooLarge = false;
  try {
    await readJsonRequestWithLimit(request, 8);
  } catch (error) {
    tooLarge = error instanceof RequestBodyTooLargeError;
  }
  assertEquals(tooLarge, true);
});

Deno.test("bounded form reader rejects oversized streamed requests", async () => {
  const request = new Request(
    "https://atmosphereaccount.com/hosts/example.com/manage",
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("action=save&value="));
          controller.enqueue(new TextEncoder().encode("too-large"));
          controller.close();
        },
      }),
    },
  );
  let tooLarge = false;
  try {
    await readFormDataRequestWithLimit(request, 8);
  } catch (error) {
    tooLarge = error instanceof RequestBodyTooLargeError;
  }
  assertEquals(tooLarge, true);
});

Deno.test("route handlers do not use unbounded request body parsers", async () => {
  for (const sourceUrl of await productionRouteSources()) {
    const source = await Deno.readTextFile(sourceUrl);
    const unbounded = /\b(?:ctx\.)?req\.(?:formData|json)\s*\(/.exec(source);
    if (unbounded) {
      throw new Error(
        `${sourceUrl.pathname} uses unbounded ${unbounded[0]}`,
      );
    }
  }
});

async function productionRouteSources(
  directory = new URL("../routes/", import.meta.url),
): Promise<URL[]> {
  const sources: URL[] = [];
  for await (const entry of Deno.readDir(directory)) {
    const entryUrl = new URL(entry.name, directory);
    if (entry.isDirectory) {
      entryUrl.pathname += "/";
      sources.push(...await productionRouteSources(entryUrl));
    } else if (
      entry.isFile && /\.tsx?$/.test(entry.name) &&
      !/\.test\.tsx?$/.test(entry.name)
    ) {
      sources.push(entryUrl);
    }
  }
  return sources;
}

Deno.test("token-bearing Atmosphere Login pages force private browser headers", () => {
  for (
    const pathname of [
      "/login/select",
      "/signin",
      "/oauth/add-account",
      "/oauth/login",
      "/oauth/create",
      "/api/login/selection",
      "/examples/atmosphere-login/callback",
      "/hosts/claim",
      "/hosts/register",
      "/hosts/pds.example/claim",
    ]
  ) {
    const headers = applySecurityHeadersForTest(pathname);
    assertEquals(
      headers.get("referrer-policy"),
      pathname === "/hosts/claim" || pathname === "/hosts/pds.example/claim"
        ? "same-origin"
        : "no-referrer",
    );
    assertEquals(headers.get("cache-control"), "private, no-store");
    assertEquals(
      headers.get("deno-cdn-cache-control"),
      "private, no-store",
    );
    assertEquals(headers.get("x-robots-tag"), "noindex, nofollow");
  }
});

Deno.test("host claim pages retain only a same-origin CSRF fallback", () => {
  assertEquals(
    applySecurityHeadersForTest("/hosts/example.com/claim").get(
      "referrer-policy",
    ),
    "same-origin",
  );
  assertEquals(
    applySecurityHeadersForTest("/oauth/login").get("referrer-policy"),
    "no-referrer",
  );
});

Deno.test("security policy disables WebAuthn after passkey removal", () => {
  const policy = applySecurityHeadersForTest("/apps").get(
    "permissions-policy",
  ) ?? "";
  assertEquals(policy.includes("publickey-credentials-create=()"), true);
  assertEquals(policy.includes("publickey-credentials-get=()"), true);
  assertEquals(policy.includes("publickey-credentials-create=(self)"), false);
  assertEquals(policy.includes("publickey-credentials-get=(self)"), false);
});

Deno.test("ordinary pages keep the default referrer policy", () => {
  const headers = applySecurityHeadersForTest("/apps");
  assertEquals(
    headers.get("referrer-policy"),
    "strict-origin-when-cross-origin",
  );
  assertEquals(headers.has("cache-control"), false);
});

Deno.test("outer response headers expose canonical artifact provenance only", () => {
  const digest = `web-source-v1:sha256:${"ab".repeat(32)}`;
  const sha = "abcdef1234567890abcdef1234567890abcdef12";
  const headers = new Headers({
    "x-atmosphere-release-sha": "route-spoof",
    "x-atmosphere-artifact-digest": "route-spoof",
    "x-atmosphere-git-sha": "route-spoof",
  });
  applyReleaseProvenanceHeadersForTest(headers, {
    artifactDigest: digest,
    gitSha: sha,
  });
  assertEquals(headers.get("x-atmosphere-release-sha"), null);
  assertEquals(headers.get("x-atmosphere-artifact-digest"), digest);
  assertEquals(headers.get("x-atmosphere-git-sha"), sha);

  applyReleaseProvenanceHeadersForTest(headers, {
    artifactDigest: null,
    gitSha: null,
  });
  assertEquals(headers.get("x-atmosphere-artifact-digest"), null);
  assertEquals(headers.get("x-atmosphere-git-sha"), null);
});

Deno.test("rendered account pages are always private and non-cacheable", () => {
  for (const pathname of ["/account", "/account/developer/apps"]) {
    const headers = applySecurityHeadersForTest(
      pathname,
      new Headers({
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=300",
      }),
    );
    assertEquals(headers.get("cache-control"), "private, no-store");
    assertEquals(
      headers.get("deno-cdn-cache-control"),
      "private, no-store",
    );
  }
});

Deno.test("all stateful application HTML is private at the outer boundary", () => {
  for (
    const pathname of [
      "/admin",
      "/admin/reviews",
      "/apps/create",
      "/apps/manage",
      "/apps/manage/host",
      "/apps/migrate-from-legacy",
      "/hosts/claim",
      "/hosts/example.com/claim",
      "/hosts/example.com/manage",
      "/oauth/add-account",
    ]
  ) {
    const headers = applySecurityHeadersForTest(
      pathname,
      new Headers({
        "content-type": "text/html; charset=utf-8",
        "deno-cache-id": "unsafe",
        "deno-cache-tag": "unsafe",
      }),
    );
    assertEquals(headers.get("cache-control"), "private, no-store");
    assertEquals(
      headers.get("deno-cdn-cache-control"),
      "private, no-store",
    );
    assertEquals(headers.get("deno-cache-id"), null);
    assertEquals(headers.get("deno-cache-tag"), null);
  }
});

Deno.test("account-state detection is exact and fail-closed", () => {
  assertEquals(
    requestHasAccountStateForTest(
      new Headers({ cookie: "locale=en; atmo_sid=session.signature" }),
    ),
    true,
  );
  assertEquals(
    requestHasAccountStateForTest(
      new Headers({ cookie: "atmo_accounts=; locale=en" }),
    ),
    true,
  );
  assertEquals(
    requestHasAccountStateForTest(
      new Headers({ authorization: "Bearer value" }),
    ),
    true,
  );
  assertEquals(
    requestHasAccountStateForTest(
      new Headers({ cookie: "not_atmo_sid=value; locale=en" }),
    ),
    false,
  );
});

Deno.test("account redirects keep their own cache policy", () => {
  const headers = applySecurityHeadersForTest(
    "/account/type",
    new Headers({ location: "/account" }),
  );
  assertEquals(headers.has("cache-control"), false);
});

Deno.test("account cache policy does not override non-HTML responses", () => {
  const headers = applySecurityHeadersForTest(
    "/account",
    new Headers({
      "content-type": "application/json; charset=utf-8",
      "cache-control": "max-age=60",
    }),
  );
  assertEquals(headers.get("cache-control"), "max-age=60");
});

Deno.test("public HTML pages are unaffected by the account cache policy", () => {
  const headers = applySecurityHeadersForTest(
    "/apps",
    new Headers({ "content-type": "text/html; charset=utf-8" }),
  );
  assertEquals(headers.has("cache-control"), false);
});

Deno.test("every page, the picker included, is cut off from other windows", () => {
  for (const pathname of ["/apps", "/login/select"]) {
    const headers = applySecurityHeadersForTest(pathname);
    assertEquals(headers.get("cross-origin-opener-policy"), "same-origin");
  }
});

Deno.test("addresses that carry another address inside them aren't public", () => {
  for (
    const address of [
      "64:ff9b::a00:1",
      "64:ff9b:1::a00:1",
      "2002:a00:1::1",
      "2001:0:4136:e378:8000:63bf:3fff:fdd2",
      "::ffff:0:7f00:1",
    ]
  ) assertEquals(isPrivateNetworkHostname(address), true);
  for (const address of ["2001:4860:4860::8888", "2606:4700::1111"]) {
    assertEquals(isPrivateNetworkHostname(address), false);
  }
});
