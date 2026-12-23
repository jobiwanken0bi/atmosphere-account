import { define } from "../utils.ts";
import {
  isLoginRequestOrigin,
  loginPickerUrlForRequest,
  trustedRequestOrigin,
} from "./atmosphere-origins.ts";
import { IS_DEV, loginOrigin, siteOrigin } from "./env.ts";

const LOGIN_HOST_PATHS = [
  "/login/select",
  "/signin",
  "/oauth/create",
  "/oauth/login",
  "/oauth/callback",
  "/oauth/client-metadata.json",
  "/oauth/jwks.json",
  "/oauth/client-jwks.json",
  "/login/jwks.json",
  "/oauth/add-account",
  "/oauth/forget",
  "/api/login/selection",
  "/api/login/account-hosts",
  "/api/identity/preview",
  // Each origin reports its own health to the deployment router.
  "/api/health",
  "/api/health/ready",
  "/api/health/serving",
  "/api/locale",
  "/favicon.ico",
  "/robots.txt",
  "/union.svg",
  "/styles.css",
  "/signin-preview.js",
  "/login-handoff.js",
  "/submit-once.js",
  "/page-skeleton.js",
  "/nav-scroll.js",
  "/account-images.js",
  "/atmosphere-login.js",
  "/atmosphere-login-server.js",
] as const;

function isAllowedLoginHostPath(pathname: string): boolean {
  if (LOGIN_HOST_PATHS.includes(pathname as typeof LOGIN_HOST_PATHS[number])) {
    return true;
  }
  return pathname.startsWith("/_fresh/") ||
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/sdk/") ||
    pathname.startsWith("/atmosphere-app-icons/") ||
    pathname.startsWith("/api/registry/avatar/");
}

export function isAllowedLoginHostPathForTest(pathname: string): boolean {
  return isAllowedLoginHostPath(pathname);
}

function redirectTo(url: string, status = 302): Response {
  return new Response(null, {
    status,
    headers: {
      location: url,
      "cache-control": "no-store",
    },
  });
}

export function usesSeparateLoginDomain(
  site = siteOrigin(),
  login = loginOrigin(),
): boolean {
  return site !== login;
}

export const loginDomainMiddleware = define.middleware((ctx) => {
  // Local and self-hosted deployments may intentionally serve both surfaces
  // from one origin. In that layout there is no separate login host to police,
  // and redirecting an ordinary page to the same origin would loop forever.
  if (!usesSeparateLoginDomain()) return ctx.next();

  const origin = trustedRequestOrigin(ctx.url, ctx.req.headers);

  if (
    !IS_DEV &&
    origin === siteOrigin() &&
    ctx.url.pathname === "/login/select" &&
    (ctx.req.method === "GET" || ctx.req.method === "HEAD")
  ) {
    return redirectTo(loginPickerUrlForRequest(ctx.url), 308);
  }

  if (!isLoginRequestOrigin(ctx.url, ctx.req.headers)) return ctx.next();

  if (isAllowedLoginHostPath(ctx.url.pathname)) return ctx.next();

  const target = new URL(ctx.url.pathname + ctx.url.search, siteOrigin());
  if (target.origin === loginOrigin()) target.pathname = "/";
  return redirectTo(target.toString());
});
