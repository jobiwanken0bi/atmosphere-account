import { oauthReauthorizationUrl, oauthSigninUrl } from "./oauth-action.ts";

function requestPath(url: URL): string {
  return `${url.pathname}${url.search}`;
}

/** Identity-only picker used by developer-registration pages. */
export function developerAuthorizationHref(url: URL): string {
  return oauthSigninUrl({
    next: requestPath(url),
    action: "developer",
    capabilities: ["identity"],
  });
}

/** Identity-only picker for hidden admin routes. The server-side allowlist
 * remains authoritative after sign-in. */
export function adminAuthorizationHref(url: URL): string {
  return oauthSigninUrl(adminRequest(url));
}

/** The same for an admin whose login is too old to trust. */
export function adminReauthorizationHref(url: URL): string {
  return oauthReauthorizationUrl(adminRequest(url));
}

function adminRequest(url: URL) {
  return {
    next: requestPath(url),
    action: "admin" as const,
    capabilities: ["identity" as const],
  };
}
