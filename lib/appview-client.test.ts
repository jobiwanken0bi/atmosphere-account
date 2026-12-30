import {
  appviewAssetSourceUrlForTest,
  appviewFetchTimeoutMs,
  appviewJsonHeadersForTest,
  appviewPageFetchTimeoutMs,
  appviewProxyRequestBodyForTest,
  appviewRequestBodyLimitForTest,
  appviewRequestHeadersForTest,
  appviewTargetUrlForTest,
  directSignupIndex,
  getPublicHostDetail,
  hostDirectoryResultForHosts,
  isGeneratedAppviewAssetPathForTest,
  listPublicAccountHosts,
  loadStagingDirectory,
  proxiedHeadersForTest,
  publishedHostClaim,
  rewriteAppviewApiUrlForTest,
  rewriteAppviewHtmlForTest,
  rewriteAppviewUrlForTest,
  seededHostDetailFallback,
  shouldBufferAppviewRequestBodyForTest,
  shouldProxyActiveSessionDocument,
  shouldProxyAppviewAssetForTest,
  shouldProxyAppviewBeforeSession,
  stagingHostDetail,
  stagingManagedHosts,
} from "./appview-client.ts";
import { assertRejects, assertThrows } from "jsr:@std/assert@1";
import { readProxyClientKey } from "./proxy-client-key.ts";
import { hostCatalogEntry } from "./host-catalog.ts";
import {
  DEFAULT_ACCOUNT_HOST_SORT,
  listSeededAccountHostFallback,
} from "./account-hosts.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}, got ${String(actual)}`);
  }
}

Deno.test("the preview index reads only explicit direct signup status, never destinations", () => {
  const row = {
    host: "open.example",
    oauthAccountCreation: true,
    signupStatus: "open",
    href: "https://different.example/",
    serviceEndpoint: "https://different.example/",
  };
  const index = directSignupIndex([
    row,
    { ...row, host: "invite.example", signupStatus: "invite_required" },
    { ...row, host: "closed.example", signupStatus: "closed" },
    { ...row, host: "unknown.example", signupStatus: "unknown" },
    { ...row, host: "external.example", oauthAccountCreation: false },
    { ...row, host: "bad.example", oauthAccountCreation: "true" },
    { ...row, host: 42 },
    {},
    null,
  ]);
  assertEquals(index.size, 2);
  assertEquals(index.get("open.example"), "open");
  assertEquals(index.get("invite.example"), "invite_required");
  assertThrows(
    () => directSignupIndex({}),
    Error,
    "Invalid public signup list",
  );
});

Deno.test("staging only reads public listing pages and deduplicates moving results", async () => {
  const [first, second] = listSeededAccountHostFallback();
  const paths: string[] = [];
  const hosts = await loadStagingDirectory((path) => {
    paths.push(path);
    return Promise.resolve({
      hosts: paths.length === 1 ? [first] : [first, second],
      total: 73,
      page: paths.length,
      pageSize: 72,
      sort: DEFAULT_ACCOUNT_HOST_SORT,
    });
  });
  assertEquals(
    paths.join(" "),
    "/api/appview/hosts?page=1&pageSize=72 /api/appview/hosts?page=2&pageSize=72",
  );
  assertEquals(hosts.length, 2);
  assertEquals(hosts[1].host, second.host);
});

Deno.test("staging previews new bios without changing operator text or signup routing", async () => {
  const row = {
    ...listSeededAccountHostFallback()[0],
    host: "pds.radial.fan",
    displayName: "pds.radial.fan",
    description: "An account host observed in the public relay inventory.",
    verificationStatus: "observed" as const,
    serviceRecordUri: null,
    serviceEndpoint: "https://pds.radial.fan",
    signupUrl: null,
    signupStatus: "invite_required" as const,
  };
  const operator = {
    ...row,
    host: "eurosky.social",
    displayName: "Published name",
    description: "The operator's own introduction",
    dataLocation: "Published location",
    serviceRecordUri: "at://operator.example/host/profile",
  };
  const claimed = {
    ...row,
    host: "pds.clear.community",
    verificationStatus: "claimed" as const,
  };
  const written = { ...claimed, description: "The operator's own words" };
  const moved = {
    ...row,
    profileHandle: "someone.example",
    profileDid: "did:plc:someone",
    avatarUrl: "https://cdn.bsky.app/img/avatar/plain/did:plc:someone/me",
  };
  const hosts = await loadStagingDirectory(() =>
    Promise.resolve({
      hosts: [
        row,
        operator,
        claimed,
        { ...written, host: "sprk.so" },
        { ...moved, host: "pds.postgame.at" },
      ],
      total: 5,
      page: 1,
      pageSize: 72,
      sort: DEFAULT_ACCOUNT_HOST_SORT,
    })
  );
  const copy = hostCatalogEntry(row.host)!;
  assertEquals(hosts[0].displayName, copy.name);
  assertEquals(hosts[0].description, copy.description);
  assertEquals(hosts[0].serviceEndpoint, row.serviceEndpoint);
  assertEquals(hosts[0].signupUrl, null);
  assertEquals(hosts[0].signupStatus, "invite_required");
  assertEquals(hosts[1].displayName, operator.displayName);
  assertEquals(hosts[1].description, operator.description);
  assertEquals(hosts[1].dataLocation, operator.dataLocation);
  // Our stand-in sentence was never the operator's, so it can go.
  assertEquals(
    hosts[2].description,
    hostCatalogEntry(claimed.host)!.description,
  );
  assertEquals(hosts[2].displayName, claimed.displayName);
  assertEquals(hosts[3].description, written.description);
  assertEquals(hosts[3].profileHandle, written.profileHandle);
  assertEquals(hosts[1].profileHandle, operator.profileHandle);
  assertEquals(hosts[4].profileHandle, "postgame.at");
  assertEquals(hosts[4].profileDid, null);
  assertEquals(hosts[4].avatarUrl, null);
});

Deno.test("a published host says who runs it, and nothing else does", () => {
  const seeded = listSeededAccountHostFallback()[0];
  const claimed = {
    ...seeded,
    verificationStatus: "claimed" as const,
    claimDid: "did:plc:operator",
    claimHandle: "operator.example",
    serviceRecordUri: "at://did:plc:operator/com.example.host/self",
  };
  const claim = publishedHostClaim(claimed);
  assertEquals(claim?.host, claimed.host);
  assertEquals(claim?.claimantDid, "did:plc:operator");
  assertEquals(claim?.claimantHandle, "operator.example");
  // The method that still has a curated host's own handle checked again.
  assertEquals(claim?.method, "oauth_atproto_account");

  assertEquals(
    publishedHostClaim({ ...claimed, verificationStatus: "observed" }),
    null,
  );
  assertEquals(publishedHostClaim({ ...claimed, claimDid: null }), null);
  assertEquals(publishedHostClaim({ ...claimed, claimHandle: null }), null);
  assertEquals(
    publishedHostClaim({ ...claimed, serviceRecordUri: null }),
    null,
  );
  // Someone else's record doesn't make them the operator.
  assertEquals(
    publishedHostClaim({
      ...claimed,
      serviceRecordUri: "at://did:plc:stranger/com.example.host/self",
    }),
    null,
  );
});

Deno.test("only staging borrows production's owners", async () => {
  assertEquals(await stagingHostDetail("sprk.so"), null);
  assertEquals((await stagingManagedHosts("did:plc:operator")).length, 0);
});

Deno.test("failed staging refresh rejects incomplete listings", async () => {
  await assertRejects(
    () =>
      loadStagingDirectory((path) => {
        if (path.includes("page=2&")) {
          return Promise.reject(new Error("offline"));
        }
        return Promise.resolve({
          hosts: listSeededAccountHostFallback(),
          total: 73,
          page: 1,
          pageSize: 72,
          sort: DEFAULT_ACCOUNT_HOST_SORT,
        });
      }),
    Error,
    "offline",
  );
});

Deno.test("public host directory propagates authoritative read failures", async () => {
  await assertRejects(
    () =>
      listPublicAccountHosts(
        {},
        () => Promise.reject(new Error("directory database unavailable")),
      ),
    Error,
    "directory database unavailable",
  );
});

Deno.test("public host detail propagates authoritative read failures", async () => {
  await assertRejects(
    () =>
      getPublicHostDetail(
        "example.com",
        () => Promise.reject(new Error("host database unavailable")),
      ),
    Error,
    "host database unavailable",
  );
});

Deno.test("early appview proxy covers DB-backed app surfaces before session hydration", () => {
  for (
    const path of [
      "/hosts/bsky.network",
      "/hosts/register",
      "/account",
      "/account/developer/apps",
      "/admin/login-apps",
      "/login/select",
      "/oauth/add-account",
      "/oauth/callback",
      "/oauth/create",
      "/oauth/forget",
      "/oauth/login",
      "/oauth/logout",
    ]
  ) {
    assertEquals(shouldProxyAppviewBeforeSession(path), true);
  }
});

Deno.test("early appview proxy keeps only public OAuth documents on the Deno edge", () => {
  for (
    const path of [
      "/oauth/client-metadata.json",
      "/oauth/jwks.json",
    ]
  ) {
    assertEquals(shouldProxyAppviewBeforeSession(path), false);
  }

  for (
    const path of [
      "/oauth/add-account",
      "/oauth/callback",
      "/oauth/create",
      "/oauth/forget",
      "/oauth/login",
      "/oauth/logout",
    ]
  ) {
    assertEquals(shouldProxyAppviewBeforeSession(path), true);
  }
});

Deno.test("public directory shell pages render on the Deno edge", () => {
  for (
    const path of [
      "/apps",
      "/apps/all",
      "/apps/categories",
      "/apps/grain",
      "/apps/create",
      "/api/apps/grain/favorite",
      "/api/appview/apps/home",
      "/hosts",
    ]
  ) {
    assertEquals(shouldProxyAppviewBeforeSession(path), false);
  }
});

Deno.test("active-session documents use the authoritative appview session", () => {
  for (const path of ["/", "/hosts", "/docs", "/terms"]) {
    const request = new Request(`https://atmosphereaccount.com${path}`, {
      headers: {
        accept: "text/html,application/xhtml+xml",
        cookie: "atmo_accounts=remembered; atmo_sid=session.signature",
        "sec-fetch-dest": "document",
      },
    });
    assertEquals(shouldProxyActiveSessionDocument(path, request, true), true);
  }
});

Deno.test("anonymous and non-document shell requests remain on the edge", () => {
  const anonymous = new Request("https://atmosphereaccount.com/apps", {
    headers: {
      accept: "text/html",
      cookie: "atmo_accounts=remembered",
    },
  });
  const json = new Request("https://atmosphereaccount.com/apps", {
    headers: {
      accept: "application/json",
      cookie: "atmo_sid=session.signature",
    },
  });
  const empty = new Request("https://atmosphereaccount.com/apps", {
    headers: {
      accept: "text/html",
      cookie: "atmo_sid=; atmo_accounts=remembered",
    },
  });
  assertEquals(
    shouldProxyActiveSessionDocument("/apps", anonymous, true),
    false,
  );
  assertEquals(shouldProxyActiveSessionDocument("/apps", json, true), false);
  assertEquals(shouldProxyActiveSessionDocument("/apps", empty, true), false);
  assertEquals(
    shouldProxyActiveSessionDocument(
      "/apps",
      new Request("https://atmosphereaccount.com/apps", {
        headers: { accept: "text/html", cookie: "atmo_sid=session.signature" },
      }),
      false,
    ),
    false,
  );
});

Deno.test("active-session proxy excludes public OAuth documents and unsafe methods", () => {
  const documentHeaders = {
    accept: "text/html",
    cookie: "atmo_sid=session.signature",
    "sec-fetch-dest": "document",
  };
  assertEquals(
    shouldProxyActiveSessionDocument(
      "/oauth/client-metadata.json",
      new Request("https://atmosphereaccount.com/oauth/client-metadata.json", {
        headers: documentHeaders,
      }),
      true,
    ),
    false,
  );
  assertEquals(
    shouldProxyActiveSessionDocument(
      "/apps",
      new Request("https://atmosphereaccount.com/apps", {
        method: "POST",
        headers: documentHeaders,
      }),
      true,
    ),
    false,
  );
});

Deno.test("legacy host arrays are normalized for paginated rolling deploys", () => {
  const hosts = listSeededAccountHostFallback().slice(0, 3).map(
    (host, index) => ({
      ...host,
      observedAccountCount: index + 1,
    }),
  );
  const result = hostDirectoryResultForHosts(
    { sort: "accounts", page: 2, pageSize: 2 },
    hosts,
  );
  assertEquals(result.total, 3);
  assertEquals(result.page, 2);
  assertEquals(result.hosts.length, 1);
  assertEquals(result.hosts[0]?.observedAccountCount, 1);
});

Deno.test("legacy host arrays prioritize account totals in the default sort", () => {
  const [claimedHost, observedHost] = listSeededAccountHostFallback().slice(
    0,
    2,
  );
  const result = hostDirectoryResultForHosts({}, [
    {
      ...observedHost,
      verificationStatus: "observed",
      observedAccountCount: 1_000,
      observedActiveAccountCount: 1_000,
    },
    {
      ...claimedHost,
      verificationStatus: "claimed",
      observedAccountCount: 1,
      observedActiveAccountCount: 0,
    },
  ]);

  assertEquals(result.sort, DEFAULT_ACCOUNT_HOST_SORT);
  assertEquals(result.hosts[0]?.host, observedHost?.host);
});

Deno.test("public host arrays do not treat unverified records as listing authority", () => {
  const now = 1_000_000_000;
  const [personal, published, detected] = listSeededAccountHostFallback().slice(
    0,
    3,
  );
  const result = hostDirectoryResultForHosts(
    { publicOnly: true, now },
    [
      {
        ...personal,
        source: "observed",
        verificationStatus: "observed",
        signupUrl: null,
        serviceRecordUri: null,
        observedActiveAccountCount: 1,
        lastIndexedAccountAt: now,
        lastActiveAt: now,
      },
      {
        ...published,
        source: "manual",
        verificationStatus: "observed",
        signupUrl: null,
        serviceRecordUri:
          "at://did:plc:host/account.atmosphere.host.service/self",
        observedActiveAccountCount: 1,
        lastIndexedAccountAt: now,
        lastActiveAt: now,
      },
      {
        ...detected,
        source: "manual",
        verificationStatus: "observed",
        serviceRecordUri:
          "at://did:plc:provider/account.atmosphere.host.service/self",
        publicIntentStatus: "detected",
        publicIntentSource: "pds_managed_invites",
        publicIntentCheckedAt: now,
        observedActiveAccountCount: 2,
        lastIndexedAccountAt: now,
        lastActiveAt: now,
      },
    ],
  );

  assertEquals(result.total, 1);
  assertEquals(result.hosts[0]?.host, detected?.host);
});

Deno.test("create-account host discovery requires trusted signup URLs", () => {
  const hosts = listSeededAccountHostFallback();
  const result = hostDirectoryResultForHosts(
    { signupStatus: "open", hasSignupUrl: true, trustedOnly: true },
    hosts,
  );

  assertEquals(
    result.hosts.map((host) => host.host).sort().join(" "),
    "blacksky.community bsky.network eurosky.social margin.cafe pckt.cafe selfhosted.social tangled.org",
  );
});

Deno.test("create-account host discovery can include open and invite hosts together", () => {
  const [first, second, third] = listSeededAccountHostFallback();
  const result = hostDirectoryResultForHosts(
    {
      signupStatuses: ["open", "invite_required"],
      hasSignupUrl: true,
      trustedOnly: true,
    },
    [
      { ...first, signupStatus: "open", signupUrl: "https://one.test/signup" },
      {
        ...second,
        signupStatus: "invite_required",
        signupUrl: "https://two.test/signup",
      },
      {
        ...third,
        signupStatus: "closed",
        signupUrl: "https://three.test/signup",
      },
    ],
  );

  assertEquals(result.hosts.length, 2);
  assertEquals(
    result.hosts.some((host) => host.signupStatus === "open"),
    true,
  );
  assertEquals(
    result.hosts.some((host) => host.signupStatus === "invite_required"),
    true,
  );
});

Deno.test("host discovery searches inferred locations", () => {
  const host = {
    ...listSeededAccountHostFallback()[0],
    inferredLocation: "North America",
  };
  const result = hostDirectoryResultForHosts(
    { query: "north america" },
    [host],
  );
  assertEquals(result.hosts.length, 1);
});

Deno.test("seeded host detail fallback only resolves exact curated hosts", () => {
  assertEquals(
    seededHostDetailFallback(" BSKY.NETWORK ")?.displayName,
    "Bluesky",
  );
  assertEquals(seededHostDetailFallback("bsky"), null);
  assertEquals(seededHostDetailFallback("example.com"), null);
});

Deno.test("early appview proxy covers DB-backed APIs before session hydration", () => {
  for (
    const path of [
      "/api/hosts/location/infer",
      "/api/account/microblog-viewer",
      "/api/appview/hosts",
      "/api/login/selection",
      "/api/login/account-hosts",
      "/api/registry/avatar/did:plc:example",
      "/api/atproto/blob",
      "/api/identity/preview",
      "/api/me/avatar",
    ]
  ) {
    assertEquals(shouldProxyAppviewBeforeSession(path), true);
  }
});

Deno.test("early appview proxy delegates Standard.site publication verification", () => {
  assertEquals(
    shouldProxyAppviewBeforeSession(
      "/.well-known/site.standard.publication/apps/grain",
    ),
    true,
  );
  assertEquals(
    shouldProxyAppviewBeforeSession(
      "/.well-known/site.standard.publication-malicious/apps/grain",
    ),
    false,
  );
});

Deno.test("Standard.site verifier runs after the early appview proxy", async () => {
  const source = await Deno.readTextFile(
    new URL("../main.ts", import.meta.url),
  );
  const appviewProxy = source.indexOf(
    "app.use(appviewEarlyProxyMiddleware)",
  );
  const verifier = source.indexOf(
    "app.use(standardSiteVerificationMiddleware)",
  );
  assertEquals(
    appviewProxy >= 0 && verifier >= 0 && appviewProxy < verifier,
    true,
  );
});

Deno.test("retired passkey routes are not forwarded to the appview", () => {
  for (
    const path of [
      "/passkeys",
      "/api/passkeys",
      "/api/passkeys/register/options",
      "/api/login/passkeys/options",
      "/api/login/passkeys/verify",
    ]
  ) {
    assertEquals(shouldProxyAppviewBeforeSession(path), false);
  }
});

Deno.test("early appview proxy leaves static, docs, and health routes on the Deno shell", () => {
  for (
    const path of [
      "/",
      "/docs",
      "/docs/atmosphere-login",
      "/terms",
      "/privacy",
      "/signin",
      "/api/health/ready",
      "/api/health/serving",
      "/oauth/client-metadata.json",
      "/oauth/jwks.json",
      "/assets/client-entry.js",
      "/atmosphere-login.js",
      "/.well-known/atproto-did",
    ]
  ) {
    assertEquals(shouldProxyAppviewBeforeSession(path), false);
  }
});

Deno.test("only namespaced appview assets are proxied from the appview bundle", () => {
  assertEquals(
    isGeneratedAppviewAssetPathForTest(
      "/_appview/assets/client-entry.js",
    ),
    true,
  );
  assertEquals(
    isGeneratedAppviewAssetPathForTest(
      "/_appview/assets/fresh-island__SignInForm-B3cwBuRQ.js",
    ),
    true,
  );
  assertEquals(
    isGeneratedAppviewAssetPathForTest("/assets/client-entry.js"),
    false,
  );
  assertEquals(isGeneratedAppviewAssetPathForTest("/styles.css"), false);
  assertEquals(
    isGeneratedAppviewAssetPathForTest("/atmosphere-login.js"),
    false,
  );
});

Deno.test("appview asset proxy is limited to trusted Atmosphere origins", () => {
  const trustedOrigins = [
    "https://atmosphereaccount.com",
    "https://login.atmosphereaccount.com",
  ];
  assertEquals(
    shouldProxyAppviewAssetForTest(
      new URL(
        "https://atmosphereaccount.com/_appview/assets/client-entry.js",
      ),
      trustedOrigins,
    ),
    true,
  );
  assertEquals(
    shouldProxyAppviewAssetForTest(
      new URL(
        "https://login.atmosphereaccount.com/_appview/assets/client-entry.js",
      ),
      trustedOrigins,
    ),
    true,
  );
  assertEquals(
    shouldProxyAppviewAssetForTest(
      new URL("https://example.com/_appview/assets/client-entry.js"),
      trustedOrigins,
    ),
    false,
  );
  assertEquals(
    shouldProxyAppviewAssetForTest(
      new URL("https://atmosphereaccount.com/assets/client-entry.js"),
      trustedOrigins,
    ),
    false,
  );
});

Deno.test("namespaced appview asset requests map back to appview build assets", () => {
  const source = appviewAssetSourceUrlForTest(
    new URL(
      "https://atmosphereaccount.com/_appview/assets/client-entry.js?v=1",
    ),
  );

  assertEquals(
    source.href,
    "https://atmosphereaccount.com/assets/client-entry.js?v=1",
  );
});

Deno.test("appview HTML keeps its generated assets in the proxy namespace", () => {
  const rewritten = rewriteAppviewHtmlForTest(
    [
      '<script type="module">import { boot } from "/assets/client.js";</script>',
      '<link rel="modulepreload" href="/assets/island.js">',
      '<script src="https://appview.example/assets/absolute.js"></script>',
      '<a href="https://appview.example/apps/spark">Spark</a>',
    ].join(""),
    "https://appview.example",
    new URL("https://atmosphereaccount.com/apps/spark"),
  );

  assertEquals(rewritten.includes('from "/_appview/assets/client.js"'), true);
  assertEquals(
    rewritten.includes('href="/_appview/assets/island.js"'),
    true,
  );
  assertEquals(
    rewritten.includes(
      'src="https://atmosphereaccount.com/_appview/assets/absolute.js"',
    ),
    true,
  );
  assertEquals(
    rewritten.includes('href="https://atmosphereaccount.com/apps/spark"'),
    true,
  );
});

Deno.test("appview fetch timeout defaults to a short public-shell budget", () => {
  assertEquals(appviewFetchTimeoutMs(null), 5000);
  assertEquals(appviewFetchTimeoutMs(""), 5000);
  assertEquals(appviewFetchTimeoutMs("not-a-number"), 5000);
  assertEquals(appviewFetchTimeoutMs("250"), 1000);
  assertEquals(appviewFetchTimeoutMs("15000"), 15000);
});

Deno.test("host claim writes have enough proxy time for bounded delivery", () => {
  assertEquals(
    appviewPageFetchTimeoutMs("/hosts/sprk.so/claim", "POST", 5000),
    20000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/hosts/sprk.so/claim", "GET", 5000),
    20000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/hosts/sprk.so/manage", "POST", 5000),
    5000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/hosts/sprk.so/claim", "POST", 20000),
    20000,
  );
});

Deno.test("OAuth flows outlive the short public-shell proxy budget", () => {
  assertEquals(
    appviewPageFetchTimeoutMs("/oauth/login", "POST", 5000),
    30000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/oauth/login", "GET", 5000),
    30000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/oauth/create", "GET", 5000),
    30000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/oauth/callback", "GET", 5000),
    30000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/oauth/login", "HEAD", 5000),
    5000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/oauth/callback", "POST", 5000),
    5000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/oauth/login", "POST", 30000),
    30000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/oauth/login", "POST", 45000),
    45000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/oauth/create", "POST", 5000),
    5000,
  );
  assertEquals(
    appviewPageFetchTimeoutMs("/oauth/add-account", "GET", 5000),
    5000,
  );
});

Deno.test("proxied appview response headers strip transport metadata but keep cookies", () => {
  const source = new Headers({
    "alt-svc": 'h3=":443"',
    "cache-control": "no-store",
    "connection": "keep-alive",
    "content-encoding": "gzip",
    "content-length": "123",
    "content-type": "text/html; charset=utf-8",
    "etag": '"abc"',
    "server": "railway-hikari",
    "transfer-encoding": "chunked",
    "x-hikari-trace": "ord1.test",
    "x-atmosphere-render-origin": "https://atmosphereaccount.com",
    "x-railway-edge": "ord1",
    "x-railway-request-id": "request-id",
  });
  source.append("set-cookie", "atmo_sid=one; Path=/; HttpOnly");
  source.append("set-cookie", "atmo_remembered_accounts=two; Path=/; HttpOnly");

  const headers = proxiedHeadersForTest(source, { page: true });

  assertEquals(headers.get("cache-control"), "no-store");
  assertEquals(headers.get("content-type"), "text/html; charset=utf-8");
  assertEquals(headers.get("x-atmosphere-appview-proxy"), "1");
  assertEquals(headers.get("x-atmosphere-appview-page-proxy"), "1");
  assertEquals(headers.has("alt-svc"), false);
  assertEquals(headers.has("connection"), false);
  assertEquals(headers.has("content-encoding"), false);
  assertEquals(headers.has("content-length"), false);
  assertEquals(headers.has("etag"), false);
  assertEquals(headers.has("server"), false);
  assertEquals(headers.has("transfer-encoding"), false);
  assertEquals(headers.has("x-hikari-trace"), false);
  assertEquals(headers.has("x-atmosphere-render-origin"), false);
  assertEquals(headers.has("x-railway-edge"), false);
  assertEquals(headers.has("x-railway-request-id"), false);
  assertEquals(headers.getSetCookie().length, 2);
});

Deno.test("appview request headers preserve browser CSRF context and overwrite proxy-owned headers", async () => {
  const input = new Headers({
    accept: "text/html",
    "accept-language": "en-US",
    authorization: "Bearer should-not-forward",
    cookie: "atmo_sid=session",
    "content-type": "application/json",
    origin: "https://atmosphereaccount.com",
    referer: "https://atmosphereaccount.com/account",
    "sec-fetch-site": "same-origin",
    "user-agent": "test-agent",
    "x-atmosphere-login": "1",
    "x-atmosphere-login-bodyless": "1",
    "x-atmosphere-client-key": "attacker-controlled",
    "x-atmosphere-public-origin": "https://evil.example",
    "x-forwarded-host": "evil.example",
    "x-forwarded-proto": "http",
  });

  const headers = await appviewRequestHeadersForTest(
    input,
    new URL("https://atmosphereaccount.com/account"),
  );

  assertEquals(headers.get("accept"), "text/html");
  assertEquals(headers.get("accept-language"), "en-US");
  assertEquals(headers.get("authorization"), null);
  assertEquals(headers.get("cookie"), "atmo_sid=session");
  assertEquals(headers.get("content-type"), "application/json");
  assertEquals(headers.get("origin"), "https://atmosphereaccount.com");
  assertEquals(headers.get("referer"), "https://atmosphereaccount.com/account");
  assertEquals(headers.get("sec-fetch-site"), "same-origin");
  assertEquals(headers.get("user-agent"), "test-agent");
  assertEquals(headers.get("x-atmosphere-login"), "1");
  assertEquals(headers.get("x-atmosphere-login-bodyless"), "1");
  assertEquals(
    headers.get("x-atmosphere-client-key") === "attacker-controlled",
    false,
  );
  assertEquals(headers.get("x-forwarded-host"), "atmosphereaccount.com");
  assertEquals(headers.get("x-forwarded-proto"), "https");
  assertEquals(
    headers.get("x-atmosphere-public-origin"),
    "https://atmosphereaccount.com",
  );
});

Deno.test("appview JSON requests carry a signed caller identity", async () => {
  const source = new Headers({
    "x-forwarded-for": "198.51.100.42",
    "x-atmosphere-client-key": "attacker-controlled",
  });
  const headers = await appviewJsonHeadersForTest(source);
  const request = new Request(
    "https://appview.example/api/appview/apps/search",
    {
      headers,
    },
  );
  const identity = await readProxyClientKey(request);

  assertEquals(headers.get("accept"), "application/json");
  assertEquals(
    headers.get("x-atmosphere-client-key") === "attacker-controlled",
    false,
  );
  assertEquals(typeof identity, "string");
  assertEquals(identity?.length, 43);
  assertEquals(
    (await appviewJsonHeadersForTest()).has("x-atmosphere-client-key"),
    false,
  );
});

Deno.test("account handoff forms are buffered before crossing the appview proxy", async () => {
  assertEquals(shouldBufferAppviewRequestBodyForTest("/login/select"), true);
  assertEquals(shouldBufferAppviewRequestBodyForTest("/apps/create"), false);

  const request = new Request(
    "https://login.atmosphereaccount.com/login/select",
    {
      method: "POST",
      body: "did=did%3Aplc%3Atest&handoff=browser",
      headers: { "content-type": "application/x-www-form-urlencoded" },
    },
  );
  const body = await appviewProxyRequestBodyForTest(
    new URL(request.url),
    request,
  );
  assertEquals(body instanceof Uint8Array, true);
  assertEquals(
    new TextDecoder().decode(body as Uint8Array),
    "did=did%3Aplc%3Atest&handoff=browser",
  );
});

Deno.test("marked bodyless handoffs never read an incoming request stream", async () => {
  const neverFinishes = new ReadableStream<Uint8Array>({
    start() {},
  });
  const request = new Request(
    "https://login.atmosphereaccount.com/login/select?did=did%3Aplc%3Atest",
    {
      method: "POST",
      body: neverFinishes,
      headers: { "x-atmosphere-login-bodyless": "1" },
    },
  );
  const body = await appviewProxyRequestBodyForTest(
    new URL(request.url),
    request,
  );
  assertEquals(body, undefined);
  await neverFinishes.cancel();
});

Deno.test("account handoff proxy rejects oversized streamed bodies", async () => {
  const request = new Request("https://atmosphereaccount.com/login/select", {
    method: "POST",
    body: "x".repeat(64 * 1024 + 1),
  });
  let rejected = false;
  try {
    await appviewProxyRequestBodyForTest(new URL(request.url), request);
  } catch {
    rejected = true;
  }
  assertEquals(rejected, true);
});

Deno.test("appview proxy bounds every streamed request body by route", async () => {
  assertEquals(
    appviewRequestBodyLimitForTest("/api/account/type"),
    256 * 1024,
  );
  assertEquals(
    appviewRequestBodyLimitForTest("/api/registry/profile"),
    256 * 1024,
  );

  const url = new URL("https://atmosphereaccount.com/api/account/type");
  const request = new Request(url, {
    method: "POST",
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(200_000));
        controller.enqueue(new Uint8Array(100_000));
        controller.close();
      },
    }),
  });
  const body = await appviewProxyRequestBodyForTest(url, request);
  let rejected = false;
  try {
    await new Response(body).arrayBuffer();
  } catch {
    rejected = true;
  }
  assertEquals(rejected, true);
});

Deno.test("appview target construction cannot escape the configured origin", () => {
  const target = appviewTargetUrlForTest(
    "https://appview.internal",
    "//attacker.example/collect?cookie=1",
  );
  assertEquals(target.origin, "https://appview.internal");
  assertEquals(target.pathname, "/collect");
  assertEquals(target.search, "?cookie=1");
});

Deno.test("appview redirects preserve OAuth HTTPS while rejecting active or private targets", () => {
  const current = new URL("https://atmosphereaccount.com/oauth/callback");
  assertEquals(
    rewriteAppviewUrlForTest(
      "/account?ok=1",
      "https://appview.internal",
      current,
    ),
    "https://atmosphereaccount.com/account?ok=1",
  );
  assertEquals(
    rewriteAppviewUrlForTest(
      "https://pds.example.com/oauth/authorize",
      "https://appview.internal",
      current,
    ),
    "https://pds.example.com/oauth/authorize",
  );
  for (
    const value of [
      "javascript:alert(1)",
      "data:text/html,hello",
      "https://user:secret@example.com/",
      "https://127.0.0.1/admin",
      "https://appview.internal.evil.example.com/collect",
    ]
  ) {
    const rewritten = rewriteAppviewUrlForTest(
      value,
      "https://appview.internal",
      current,
    );
    if (value.includes("internal.evil")) {
      assertEquals(rewritten, value);
    } else {
      assertEquals(rewritten, null);
    }
  }
});

Deno.test("media redirects preserve only allowlisted signed object URLs", () => {
  const signed = new URL(
    "https://derived-media.up.railway.app/atmosphere/v1/blob.webp",
  );
  signed.search = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": "AKIAEXAMPLE/20260812/iad/s3/aws4_request",
    "X-Amz-Date": "20260812T120000Z",
    "X-Amz-Expires": "604800",
    "X-Amz-SignedHeaders": "host",
    "X-Amz-Signature": "a".repeat(64),
  }).toString();

  const mediaPaths = [
    "/api/atproto/blob?did=did%3Aplc%3Aa&cid=bafy",
    "/api/registry/banner/did%3Aplc%3Aa",
    "/api/registry/og-banner/did%3Aplc%3Aa",
    "/api/registry/project-og/example.test",
    "/api/registry/screenshot/did%3Aplc%3Aa/3",
  ];
  for (const path of mediaPaths) {
    assertEquals(
      rewriteAppviewApiUrlForTest(
        signed.toString(),
        "https://appview.internal",
        new URL(path, "https://atmosphereaccount.com"),
        ["https://derived-media.up.railway.app"],
      ),
      signed.toString(),
    );
  }
  const current = new URL(mediaPaths[0], "https://atmosphereaccount.com");
  assertEquals(
    rewriteAppviewApiUrlForTest(
      signed.toString(),
      "https://appview.internal",
      current,
      [],
    ),
    null,
  );
  signed.hostname = "attacker.example";
  assertEquals(
    rewriteAppviewApiUrlForTest(
      signed.toString(),
      "https://appview.internal",
      current,
      ["https://derived-media.up.railway.app"],
    ),
    null,
  );
  signed.hostname = "derived-media.up.railway.app";
  signed.searchParams.delete("X-Amz-Signature");
  assertEquals(
    rewriteAppviewApiUrlForTest(
      signed.toString(),
      "https://appview.internal",
      current,
      ["https://derived-media.up.railway.app"],
    ),
    null,
  );
});

Deno.test("AppView preserves local callbacks only where the picker answers an app", () => {
  const remote = "https://appview.internal";
  const answers = ["/login/select", "/oauth/create"].map((path) =>
    new URL(`https://login.atmosphereaccount.com${path}`)
  );
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
    const callback = `http://${host}:5173/selected?state=one`;
    for (const current of answers) {
      assertEquals(
        rewriteAppviewUrlForTest(callback, remote, current),
        callback,
      );
    }
    for (const path of ["/oauth/callback", "/api/media/blob", "/account"]) {
      assertEquals(
        rewriteAppviewUrlForTest(
          callback,
          remote,
          new URL(`https://atmosphereaccount.com${path}`),
        ),
        null,
      );
    }
  }
  for (
    const callback of [
      "http://10.0.0.1/",
      "http://app.localhost/",
      "https://127.0.0.1/",
    ]
  ) {
    for (const current of answers) {
      assertEquals(rewriteAppviewUrlForTest(callback, remote, current), null);
    }
  }
});

Deno.test("a host search puts the best match first, unless sorted by name", () => {
  const [seed] = listSeededAccountHostFallback();
  const host = (name: string, description: string, accounts: number) => ({
    ...seed,
    host: `${name.toLowerCase()}.example`,
    displayName: name,
    description,
    profileHandle: null,
    matchPatterns: [],
    dataLocation: null,
    inferredLocation: null,
    observedAccountCount: accounts,
  });
  const hosts = [
    host("Big", "A place to share photos.", 900),
    host("Aperture", "For photography.", 90),
    host("Photo", "A small host.", 9),
    host("Other", "Start here.", 9_000),
  ];
  const search = (query: string, sort?: "name") => {
    const result = hostDirectoryResultForHosts({ query, sort }, hosts);
    return result.hosts.map((it) => it.displayName).join() +
      (result.close ? " are close" : "");
  };
  assertEquals(search("photo"), "Photo,Big,Aperture");
  assertEquals(search("photo", "name"), "Aperture,Big,Photo");
  assertEquals(search("apperture"), "Aperture are close");
  assertEquals(search("art"), "");
});
