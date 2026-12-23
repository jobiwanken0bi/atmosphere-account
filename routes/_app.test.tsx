import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import App, { needsEagerSigninEnhancer, screenName } from "./_app.tsx";

function assertEquals(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

function assertIncludes(value: string, expected: string): void {
  if (!value.includes(expected)) {
    throw new Error(`Expected rendered app shell to include ${expected}`);
  }
}

function assertOmits(value: string, expected: string): void {
  if (value.includes(expected)) {
    throw new Error(`Expected rendered app shell to omit ${expected}`);
  }
}

function renderAppShell(
  pathname: string,
  signedIn = false,
  remembered = false,
  pageMeta: Record<string, unknown> = {},
): string {
  const ctx = {
    Component: () => <main>Page</main>,
    state: {
      locale: "en",
      pageMeta,
      user: signedIn ? { did: "did:plc:test", handle: "test.example" } : null,
      rememberedAccounts: remembered
        ? [{ did: "did:plc:remembered", handle: "remembered.example" }]
        : [],
    },
    url: new URL(pathname, "https://atmosphereaccount.com"),
  };
  return renderToString(h(App, ctx as never));
}

Deno.test("app shell uses page-specific preview titles and descriptions", () => {
  const html = renderAppShell("/hosts", false, false, {
    title: "Apps",
    description: "Discover apps and services in the Atmosphere.",
  });

  assertIncludes(html, "<title>Apps</title>");
  assertIncludes(html, 'property="og:title" content="Apps"');
  assertIncludes(
    html,
    'name="twitter:description" content="Discover apps and services in the Atmosphere."',
  );
  assertIncludes(html, 'property="og:image:type" content="image/png"');
});

Deno.test("link previews are absolute, consistent and independent of personal state", () => {
  const html = renderAppShell(
    "/signin?mode=create&client_id=private.example",
    true,
    true,
  );
  const url = html.match(/property="og:image" content="([^"]+)"/)![1];
  assertEquals(new URL(url).pathname, "/og/create.jpg");
  assertIncludes(url, "?__frsh_c=");
  assertIncludes(html, `name="twitter:image" content="${url}"`);
  assertIncludes(
    html,
    'name="twitter:image:alt" content="Atmosphere — Create an account"',
  );
  assertIncludes(html, 'property="og:image:type" content="image/jpeg"');
  assertOmits(html, "private.example");
  assertOmits(html, "remembered.example");
  assertIncludes(renderAppShell("/signin"), "/og/signin.jpg");
  assertIncludes(
    renderAppShell("/missing", false, false, { preview: "not-found" }),
    "/og/not-found.jpg",
  );
});

Deno.test("host overrides and individual docs titles survive the shared layouts", () => {
  const host = "https://atmosphereaccount.com/api/og/host/test.example?v=4";
  const html = renderAppShell("/hosts/test.example", false, false, {
    imageUrl: host,
    imageType: "image/png",
    imageAlt: "Example Host",
  });
  assertIncludes(html, `property="og:image" content="${host}"`);
  assertIncludes(html, 'name="twitter:image:alt" content="Example Host"');
  assertOmits(html, "og-hosts.png");
  const docs = renderAppShell("/docs/reference", false, false, {
    title: "SDK reference",
    description: "Use the SDK.",
    markdownUrl: "/docs/reference.md",
  });
  assertIncludes(docs, "/og-developer.png?");
  assertIncludes(docs, 'property="og:title" content="SDK reference"');
  assertIncludes(docs, 'name="twitter:description" content="Use the SDK."');
  assertIncludes(docs, 'type="text/markdown" href="/docs/reference.md"');
  assertOmits(html, "text/markdown");
});

Deno.test("app shell emits a Standard.site document verification backlink", () => {
  const uri = "at://did:plc:product/site.standard.document/3m4standardxx";
  const html = renderAppShell(
    "/apps/grain?update=3m4standardxx",
    false,
    false,
    {
      standardSiteDocumentUri: uri,
    },
  );

  assertIncludes(
    html,
    `rel="site.standard.document" href="${uri}"`,
  );
  assertOmits(renderAppShell("/apps/grain"), "site.standard.document");
});

Deno.test("global app eagerly loads sign-in enhancement only for initial forms", () => {
  assertEquals(needsEagerSigninEnhancer("/signin"), true);

  for (
    const pathname of [
      "/",
      "/apps",
      "/apps/all",
      "/hosts",
      "/account/products",
      "/docs",
    ]
  ) {
    assertEquals(needsEagerSigninEnhancer(pathname), false);
  }
});

Deno.test("public app shell defers contextual sign-in modules", () => {
  const html = renderAppShell("/hosts");

  assertOmits(html, "signin-preview-runtime");
  assertOmits(html, "login-handoff-runtime");
  assertIncludes(html, 'id="submit-once-runtime"');
  assertOmits(html, "fonts.googleapis.com");
  assertOmits(html, "fonts.gstatic.com");
  assertOmits(html, "app-media-fallback.js");
});

Deno.test("app shell preserves eager sign-in and saved-account handoff", () => {
  const signinHtml = renderAppShell("/signin");
  assertIncludes(signinHtml, 'id="signin-preview-runtime"');
  assertIncludes(signinHtml, 'id="login-handoff-runtime"');

  const signedInDirectoryHtml = renderAppShell("/hosts", true);
  assertOmits(signedInDirectoryHtml, "signin-preview-runtime");
  assertIncludes(signedInDirectoryHtml, 'id="login-handoff-runtime"');

  const signedInAccountHtml = renderAppShell("/account", true);
  assertOmits(signedInAccountHtml, "signin-preview-runtime");
  assertIncludes(signedInAccountHtml, 'id="login-handoff-runtime"');

  const rememberedDirectoryHtml = renderAppShell("/hosts", false, true);
  assertOmits(rememberedDirectoryHtml, "signin-preview-runtime");
  assertIncludes(rememberedDirectoryHtml, 'id="login-handoff-runtime"');
});

Deno.test("global static assets carry Fresh immutable-cache locks", () => {
  const html = renderAppShell("/docs");
  for (
    const path of [
      "/styles.css",
      "/favicon.ico",
      "/union.svg",
      "/page-skeleton.js",
      "/submit-once.js",
      "/nav-scroll.js",
      "/docs.js",
      "/og-developer.png",
    ]
  ) {
    assertIncludes(html, `${path}?__frsh_c=`);
  }
});

Deno.test("pages load early only where opening one changes nothing", () => {
  const rules = (path: string) =>
    renderAppShell(path).match(
      /<script type="speculationrules">(.*?)<\/script>/,
    )?.[1];
  const { prefetch: [{ where }] } = JSON.parse(rules("/hosts")!);
  const [reading, doing] = where.and;
  const matches = (patterns: string[], path: string) =>
    patterns.some((pathname) =>
      new URLPattern({ pathname }).test({ pathname: path })
    );
  const early = (path: string) =>
    matches(reading.href_matches, path) &&
    !matches(doing.not.href_matches, path);
  for (const path of ["/", "/hosts", "/hosts/bsky.network", "/docs/apps"]) {
    assertEquals([path, early(path)], [path, true]);
  }
  for (
    const path of [
      "/signin",
      "/account",
      "/oauth/logout",
      "/oauth/create",
      "/login/select",
      "/hosts/claim",
      "/hosts/register",
      "/hosts/oauth-entry",
      "/hosts/bsky.network/claim",
      "/hosts/bsky.network/manage",
      "/admin",
      "/api/health",
    ]
  ) assertEquals([path, early(path)], [path, false]);
});

Deno.test("the explainer loads the app wave and homepage styles only on home", () => {
  const home = renderAppShell("/");
  assertIncludes(home, "/app-wave.js?__frsh_c=");
  assertIncludes(home, "/grab.js?__frsh_c=");
  assertIncludes(home, "/spaces.js?__frsh_c=");
  assertIncludes(home, "/handle-wheel.js?__frsh_c=");
  assertIncludes(home, "/assets/home.css?__frsh_c=");
  assertOmits(home, "/assets/screens.css");
  // The preload only helps if the font asks for exactly the same address.
  const font = home.match(/as="font"[^>]*href="([^"]+)"/)![1];
  assertIncludes(font, "/assets/dm-sans-latin.woff2?__frsh_c=");
  assertIncludes(home, `src:url('${font}')`);
  for (const route of ["/hosts", "/signin", "/docs", "/account"]) {
    const html = renderAppShell(route);
    assertIncludes(html, "/assets/kit.css?__frsh_c=");
    assertIncludes(html, "/assets/screens.css?__frsh_c=");
    assertOmits(html, "/assets/home.css");
    assertOmits(html, "/app-wave.js");
    assertOmits(html, "/grab.js");
    assertOmits(html, "/spaces.js");
    assertOmits(html, "/handle-wheel.js");
    assertEquals(html.includes("/hosts.js"), route === "/hosts");
  }
});

Deno.test("pages with details that open hold their clouds still", () => {
  for (
    const [path, wanted] of [
      ["/hosts/pds.example", true],
      ["/hosts", false],
      ["/hosts/pds.example/manage", true],
      ["/hosts/pds.example/claim", true],
      ["/admin/login-apps", true],
      ["/signin", false],
    ] as const
  ) {
    const html = renderAppShell(path);
    assertEquals([path, html.includes("/host-details.js")], [path, wanted]);
  }
});

Deno.test("the browser's tab says which screen it's on", () => {
  const name = (path: string) =>
    screenName(new URL(path, "https://atmosphereaccount.com"));
  assertEquals(name("/signin?next=%2Faccount"), "Login");
  assertEquals(name("/signin?mode=create"), "Create Account");
  assertEquals(name("/account"), "Manage");
  assertEquals(name("/hosts/pds.example/manage"), "Manage Host");
  assertEquals(name("/"), null);
});
