import { type AccountHost, type AccountHostLookup } from "./account-hosts.ts";
import { checkedAccountPage } from "./host-account-pages.ts";
import { hostCatalogEntry } from "./host-catalog.ts";
import { isPrivateNetworkHostname } from "./security.ts";

export interface HostAccountRouteState {
  host: string;
  displayName: string;
  accountManagementUrl: string | null;
  serviceEndpoint: string | null;
  directoryUrl: string;
  supportUrl: string | null;
  manifestUrl: string | null;
  source:
    | "explicit_account_management_url"
    | "legacy_dashboard_url"
    | "derived_service_endpoint"
    | "unknown";
}

export function buildHostAccountRoute(input: {
  host: AccountHost | null;
  lookup?: AccountHostLookup | null;
}): HostAccountRouteState | null {
  const host = input.host?.host ?? input.lookup?.host ?? null;
  if (!host) return null;

  const serviceEndpoint = input.host?.serviceEndpoint ??
    input.lookup?.endpoint ??
    null;
  const explicitAccountManagementUrl = safePublicHostUrl(
    input.host?.accountManagementUrl,
  );
  const legacyDashboardUrl = safePublicHostUrl(input.host?.dashboardUrl);
  const derivedAccountManagementUrl = derivePdsAccountManagementUrl(
    serviceEndpoint,
  );
  const accountManagementUrl = explicitAccountManagementUrl ??
    legacyDashboardUrl ?? derivedAccountManagementUrl;
  const source = explicitAccountManagementUrl
    ? "explicit_account_management_url"
    : legacyDashboardUrl
    ? "legacy_dashboard_url"
    : derivedAccountManagementUrl
    ? "derived_service_endpoint"
    : "unknown";

  return {
    host,
    displayName: input.host?.displayName ?? input.lookup?.displayName ?? host,
    accountManagementUrl,
    serviceEndpoint,
    directoryUrl: `/hosts/${encodeURIComponent(host)}`,
    supportUrl: safePublicHostUrl(input.host?.supportUrl),
    manifestUrl: safePublicHostUrl(input.host?.capabilityManifestUrl),
    source,
  };
}

/** Use the operator's published homepage. For unclaimed hosts, the catalog
 * can point to an introduction even when the index still lists the app. */
export function hostWebsiteUrl(
  host: Pick<
    AccountHost,
    "host" | "verificationStatus" | "serviceRecordUri" | "homepageUrl"
  >,
): string | null {
  const website = safePublicHostUrl(host.homepageUrl);
  if (host.verificationStatus !== "observed" || host.serviceRecordUri) {
    return website;
  }
  return safePublicHostUrl(hostCatalogEntry(host.host)?.homepageUrl) ?? website;
}

/**
 * Where people change their password, devices and app access: the page their
 * host gave us, or the one we found there ourselves. Until someone speaks for a
 * host, any address saved for it is only an older guess of ours.
 */
export function hostAccountSettingsUrl(
  host:
    | (
      & Pick<AccountHost, "host">
      & Partial<
        Pick<
          AccountHost,
          | "accountManagementUrl"
          | "dashboardUrl"
          | "serviceRecordUri"
          | "verificationStatus"
        >
      >
    )
    | null,
): string | null {
  if (!host) return null;
  const saved = safePublicHostUrl(host.accountManagementUrl) ??
    safePublicHostUrl(host.dashboardUrl);
  const checked = checkedAccountPage(host.host);
  return host.verificationStatus === "observed" && !host.serviceRecordUri
    ? checked ?? saved
    : saved ?? checked;
}

/**
 * The reference PDS serves its account-management UI from `/account` on the
 * PDS origin. Hosts can still publish an explicit override for custom setups.
 */
export function derivePdsAccountManagementUrl(
  serviceEndpoint: string | null | undefined,
): string | null {
  const endpoint = safePublicHostUrl(serviceEndpoint);
  if (!endpoint) return null;
  const url = new URL(endpoint);
  url.pathname = "/account";
  url.search = "";
  url.hash = "";
  return url.toString();
}

export function safePublicHostUrl(
  value: string | null | undefined,
): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (isPrivateNetworkHostname(url.hostname)) return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}
