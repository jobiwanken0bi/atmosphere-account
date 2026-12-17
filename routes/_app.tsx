import { define } from "../utils.ts";
import { asset } from "fresh/runtime";
import { getMessages, I18nProvider, localeDirection } from "../i18n/mod.ts";

/**
 * Pages with a sign-in form in the initial HTML need the enhancer eagerly.
 * Contextual sign-in dialogs load it only when they open, so public directory
 * pages do not pay for the form runtime during their initial render.
 */
export function needsEagerSigninEnhancer(
  pathname: string,
): boolean {
  return pathname === "/signin" || pathname === "/login/select";
}

/**
 * The preload and the font have to share one address, or it's downloaded twice
 * and arrives late. This one can also be cached for good, so it's only ever
 * fetched once. Until then Arial stands in, stretched to take up the same room,
 * so nothing moves when the real one turns up.
 */
const DM_SANS = asset("/assets/dm-sans-latin.woff2");
// Single quotes, because double ones would be escaped on the way out.
const standIn = (weight: string, local: string, size: number) =>
  `@font-face{font-family:'DM Sans stand-in';font-weight:${weight};src:${local};size-adjust:${size}%;ascent-override:${
    (9920 / size).toFixed(1)
  }%;descent-override:${(3100 / size).toFixed(1)}%;line-gap-override:0%}`;
const FONT_FACES =
  `@font-face{font-family:'DM Sans';font-style:normal;font-weight:100 1000;font-display:swap;src:url('${DM_SANS}') format('woff2')}` +
  standIn("100 560", "local('Arial'),local('Roboto')", 105) +
  standIn("561 1000", "local('Arial Bold'),local('Roboto Bold')", 101);

/** Open Graph / social crawlers prefer absolute image URLs. Set FRESH_PUBLIC_SITE_URL on the web service (e.g. https://atmosphereaccount.com). */
function socialImageUrl(path: string): string {
  // Already absolute — return as-is so callers that pass a full URL
  // (e.g. pageMeta.imageUrl built with ctx.url.origin) don't get double-prefixed.
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const base = Deno.env.get("FRESH_PUBLIC_SITE_URL")?.replace(/\/$/, "");
  if (base) return `${base}${path.startsWith("/") ? path : `/${path}`}`;
  return path;
}

/** What the slate bar says, for the browser's tab. Pages people share set their
 * own title instead. */
export function screenName(url: URL): string | null {
  const path = url.pathname;
  if (path === "/signin") {
    return url.searchParams.get("mode") === "create"
      ? "Create Account"
      : "Login";
  }
  if (path === "/login/select") return "Login with Atmosphere";
  if (path === "/welcome") return "You’re All Set";
  if (path === "/account") return "Manage";
  if (path.startsWith("/account/developer/")) return "Your App";
  if (path === "/hosts/claim") return "Claim Your Host";
  if (/^\/hosts\/[^/]+\/claim$/.test(path)) return "Claim Host";
  if (/^\/hosts\/[^/]+\/manage$/.test(path)) return "Manage Host";
  return path === "/admin" || path.startsWith("/admin/") ? "Admin" : null;
}

/** The longer flows bring their own layout on top of the shared screens. */
function screenStylesheets(path: string): string[] {
  if (/^\/hosts\/[^/]+\/manage/.test(path)) {
    return [asset("/assets/manage.css")];
  }
  if (
    path === "/hosts/claim" || path === "/hosts/register" ||
    /^\/hosts\/[^/]+\/claim/.test(path) || path.startsWith("/dev/host")
  ) return [asset("/assets/claim.css")];
  if (/^\/(account|admin|developer|examples)(\/|$)/.test(path)) {
    return [asset("/assets/account.css")];
  }
  if (/^\/(docs|terms|privacy)(\/|$)/.test(path)) {
    return [asset("/assets/docs.css")];
  }
  return [];
}

export default define.page(function App(ctx) {
  const { Component, state, url } = ctx;
  const locale = state.locale;
  const t = getMessages(locale);
  const htmlClass = url.pathname === "/" ? "sky-static is-home" : "sky-static";
  const bodyClass = "sky-bg";
  const isStandaloneLoginPicker = url.pathname === "/login/select";
  const signedIn = Boolean(state.user);
  const needsSigninPreview = needsEagerSigninEnhancer(url.pathname);
  const hasRememberedAccounts = (state.rememberedAccounts?.length ?? 0) > 0;
  const needsLoginHandoff = needsSigninPreview || signedIn ||
    hasRememberedAccounts ||
    /^\/hosts\/[^/]+$/.test(url.pathname);
  const needsDocsScript = url.pathname === "/docs" ||
    url.pathname.startsWith("/docs/");
  const needsAccountImages = signedIn || url.pathname.startsWith("/hosts") ||
    url.pathname === "/signin" || url.pathname === "/login/select" ||
    url.pathname === "/welcome";
  const needsBskyCdnPreconnect = url.pathname.startsWith("/hosts") ||
    url.pathname.startsWith("/account") ||
    url.pathname.startsWith("/signin") ||
    url.pathname.startsWith("/login") ||
    url.pathname.startsWith("/users");
  const socialImagePath = url.pathname.startsWith("/docs") ||
      url.pathname.startsWith("/developer-resources")
    ? "/og-developer.png"
    : url.pathname.startsWith("/hosts")
    ? "/og-hosts.png"
    : "/og-hero.png";
  const defaultSocialImageAlt = url.pathname.startsWith("/docs") ||
      url.pathname.startsWith("/developer-resources")
    ? "Atmosphere developer resources: tools to make the Atmosphere easier to understand."
    : url.pathname.startsWith("/hosts")
    ? "Atmosphere account hosts: where your account lives."
    : t.meta.ogImageAlt;
  /**
   * Per-page OG overrides set by route handlers via `ctx.state.pageMeta`.
   * Used by project pages so the project's banner becomes the share-card
   * image (instead of the generic `/og-explore.png`) and the title /
   * description match the project. We still fall back to the site-wide
   * defaults for any field a page doesn't override.
   */
  const pageMeta = state.pageMeta ?? {};
  const name = screenName(url);
  const pageTitle = pageMeta.title ??
    (name ? `${name} — Atmosphere Account` : t.meta.title);
  const pageDescription = pageMeta.description ?? t.meta.description;
  const pageOgType = pageMeta.ogType ?? "website";
  const pageOgImage = pageMeta.imageUrl
    ? socialImageUrl(pageMeta.imageUrl)
    : socialImageUrl(asset(socialImagePath));
  const pageOgImageType = pageMeta.imageType ??
    (pageMeta.imageUrl ? "image/jpeg" : "image/png");
  const pageOgImageAlt = pageMeta.imageAlt ?? defaultSocialImageAlt;
  const pageOgImageWidth = pageMeta.imageWidth ?? 1200;
  const pageOgImageHeight = pageMeta.imageHeight ?? 630;
  return (
    <html lang={locale} dir={localeDirection(locale)} class={htmlClass}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        {
          /* Light-only design: opt out of browser auto-dark so the sky gradient
            and native controls don't get force-darkened on dark-mode devices. */
        }
        <meta name="color-scheme" content="light" />
        <title>{pageTitle}</title>
        <meta name="description" content={pageDescription} />
        <meta property="og:title" content={pageMeta.title ?? t.meta.ogTitle} />
        <meta
          property="og:description"
          content={pageMeta.description ?? t.meta.ogDescription}
        />
        <meta property="og:locale" content={locale} />
        <meta property="og:type" content={pageOgType} />
        {pageMeta.canonicalUrl && (
          <>
            <link rel="canonical" href={pageMeta.canonicalUrl} />
            <meta property="og:url" content={pageMeta.canonicalUrl} />
          </>
        )}
        {pageMeta.standardSiteDocumentUri && (
          <link
            rel="site.standard.document"
            href={pageMeta.standardSiteDocumentUri}
          />
        )}
        <meta
          name="twitter:title"
          content={pageMeta.title ?? t.meta.ogTitle}
        />
        <meta
          name="twitter:description"
          content={pageMeta.description ?? t.meta.ogDescription}
        />
        <meta property="og:image" content={pageOgImage} />
        <meta property="og:image:secure_url" content={pageOgImage} />
        <meta
          property="og:image:type"
          content={pageOgImageType}
        />
        <meta property="og:image:width" content={String(pageOgImageWidth)} />
        <meta property="og:image:height" content={String(pageOgImageHeight)} />
        <meta property="og:image:alt" content={pageOgImageAlt} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={pageOgImage} />
        <link rel="icon" href={asset("/favicon.ico")} sizes="any" />
        <link rel="icon" type="image/svg+xml" href={asset("/union.svg")} />
        <link rel="apple-touch-icon" href={asset("/union.svg")} />
        <link
          rel="preload"
          as="font"
          type="font/woff2"
          href={DM_SANS}
          crossOrigin="anonymous"
        />
        <style>{FONT_FACES}</style>
        <link rel="stylesheet" href={asset("/styles.css")} />
        <link rel="stylesheet" href={asset("/assets/kit.css")} />
        <link
          rel="stylesheet"
          href={asset(
            url.pathname === "/" ? "/assets/home.css" : "/assets/screens.css",
          )}
        />
        {screenStylesheets(url.pathname).map((href) => (
          <link key={href} rel="stylesheet" href={href} />
        ))}
        {needsBskyCdnPreconnect && (
          <link rel="preconnect" href="https://cdn.bsky.app" />
        )}
      </head>
      <body class={bodyClass}>
        <I18nProvider locale={locale}>
          <Component />
        </I18nProvider>
        <script type="module" src={asset("/page-skeleton.js")} />
        <script
          id="submit-once-runtime"
          type="module"
          src={asset("/submit-once.js")}
        />
        {needsLoginHandoff && (
          <script
            id="login-handoff-runtime"
            type="module"
            src={asset("/login-handoff.js")}
          />
        )}
        {!isStandaloneLoginPicker && (
          <script type="module" src={asset("/nav-scroll.js")} />
        )}
        {url.pathname === "/" && (
          <>
            <script type="module" src={asset("/app-wave.js")} />
            <script type="module" src={asset("/grab.js")} />
            <script type="module" src={asset("/spaces.js")} />
            <script type="module" src={asset("/handle-wheel.js")} />
          </>
        )}
        {url.pathname === "/hosts" && (
          <script type="module" src={asset("/hosts.js")} />
        )}
        {needsAccountImages && (
          <script type="module" src={asset("/account-images.js")} />
        )}
        {needsDocsScript && <script type="module" src={asset("/docs.js")} />}
        {needsSigninPreview && (
          <script
            id="signin-preview-runtime"
            type="module"
            src={asset("/signin-preview.js")}
          />
        )}
      </body>
    </html>
  );
});
