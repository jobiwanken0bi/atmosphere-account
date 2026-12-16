import DirectoryFilters, {
  type FilterLink,
} from "../components/HostFilters.tsx";
import { define } from "../utils.ts";
import Nav from "../components/Nav.tsx";
import Footer from "../components/Footer.tsx";
import AtmosphereHandle from "../components/AtmosphereHandle.tsx";
import HostMark from "../components/hosts/HostMark.tsx";
import { buildAccountMenuProps } from "../lib/account-menu-props.ts";
import type {
  AccountHost,
  AccountHostDirectoryOptions,
  AccountHostDirectoryResult,
  AccountHostSort,
  HostSignupStatus,
  HostVerificationStatus,
} from "../lib/account-hosts.ts";
import { DEFAULT_ACCOUNT_HOST_SORT } from "../lib/account-hosts.ts";
import { accountHostAvailability } from "../lib/account-hosts.ts";
import { listHostsFromAppview } from "../lib/appview-client.ts";
import {
  hostDirectoryDomain,
  hostFriendlyProfile,
} from "../lib/host-friendly.ts";
import { hostHasCurrentConformance } from "../lib/host-conformance.ts";
import { hostDetailHref } from "../lib/host-directory-navigation.ts";
import { getMessages } from "../i18n/mod.ts";
import ContextualSignInLink from "../islands/ContextualSignInLink.tsx";
import {
  HOST_MANAGEMENT_CAPABILITIES,
  oauthSigninUrl,
} from "../lib/oauth-action.ts";

export default define.page(async function HostsPage(ctx) {
  const copy = getMessages(ctx.state.locale).hostsDirectory;
  ctx.state.pageMeta = {
    title: copy.metaTitle,
    description: copy.metaDescription,
    canonicalUrl: new URL("/hosts", ctx.url.origin).href,
  };
  const input = readDirectoryInput(ctx.url.searchParams);
  const appliedFilterCount = activeFilterCount(input);
  let loadFailed = false;
  const result = await loadHostsResult(input).catch((err) => {
    console.warn("[hosts] appview host list failed:", err);
    loadFailed = true;
    return emptyHostResult(input);
  });
  const { hosts: visibleHosts } = result;
  const pageCount = Math.max(1, Math.ceil(result.total / result.pageSize));
  const directoryReturnTo = hostDirectoryHref(input, result.page);
  const filters: FilterLink[] = [];
  if (input.query) {
    filters.push({
      label: input.query,
      href: hostDirectoryHref({ ...input, query: "" }, 1),
    });
  }
  if (input.signupStatus !== "all") {
    filters.push({
      label: input.signupStatus === "open"
        ? copy.signupOpen
        : copy.signupInvite,
      href: hostDirectoryHref({ ...input, signupStatus: "all" }, 1),
    });
  }
  if (input.verificationStatus !== "all") {
    filters.push({
      label: input.verificationStatus === "verified"
        ? copy.verificationVerified
        : input.verificationStatus === "claimed"
        ? copy.verificationClaimed
        : copy.verificationObserved,
      href: hostDirectoryHref({ ...input, verificationStatus: "all" }, 1),
    });
  }
  if (input.sort !== DEFAULT_ACCOUNT_HOST_SORT) {
    filters.push({
      label: input.sort === "name"
        ? copy.sortName
        : input.sort === "recent"
        ? copy.sortRecent
        : input.sort === "accounts"
        ? copy.sortAccounts
        : copy.sortRecommended,
      href: hostDirectoryHref({ ...input, sort: DEFAULT_ACCOUNT_HOST_SORT }, 1),
    });
  }
  const account = buildAccountMenuProps(ctx.state);
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} active="hosts" />
        <main class="hosts-section" id="main-content">
          <div class="container hosts-container">
            <header class="hosts-header">
              <div>
                <p class="text-eyebrow">{copy.eyebrow}</p>
                <h1 class="text-section">{copy.headline}</h1>
                <p class="text-body mt-2">
                  {copy.intro}
                </p>
              </div>
            </header>

            <div class="hosts-search-panel">
              <form
                class="hosts-search-form"
                method="GET"
                action="/hosts"
                role="search"
              >
                <div class="explore-search-form hosts-search-query">
                  <svg
                    aria-hidden="true"
                    width="19"
                    height="19"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.9"
                    stroke-linecap="round"
                  >
                    <circle cx="10.5" cy="10.5" r="7.25" />
                    <path d="m16 16 5 5" />
                  </svg>
                  <label class="visually-hidden" for="hosts-search-input">
                    {copy.searchLabel}
                  </label>
                  <input
                    id="hosts-search-input"
                    class="explore-search-input"
                    name="q"
                    type="search"
                    value={input.query}
                    autoComplete="off"
                    spellcheck={false}
                    placeholder={copy.searchPlaceholder}
                  />
                  <button type="submit" class="explore-search-submit">
                    {copy.search}
                  </button>
                </div>
                <details class="hosts-filter-menu">
                  <summary
                    class="hosts-filter-trigger"
                    aria-label={appliedFilterCount > 0
                      ? copy.activeFilters(appliedFilterCount)
                      : copy.filters}
                    title={copy.filters}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      width="18"
                      height="18"
                    >
                      <path
                        d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M10 14v6"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.8"
                        stroke-linecap="round"
                      />
                    </svg>
                    <span class="hosts-filter-trigger-label">
                      {copy.filters}
                    </span>
                    {appliedFilterCount > 0 && (
                      <span
                        class="hosts-filter-count"
                        aria-label={copy.activeFilters(appliedFilterCount)}
                      >
                        {appliedFilterCount}
                      </span>
                    )}
                  </summary>
                  <div class="hosts-filter-popover">
                    <label class="hosts-filter-field">
                      <span>{copy.sortLabel}</span>
                      <select name="sort">
                        <option
                          value="recommended"
                          selected={input.sort === "recommended"}
                        >
                          {copy.sortRecommended}
                        </option>
                        <option
                          value="accounts"
                          selected={input.sort === "accounts"}
                        >
                          {copy.sortAccounts}
                        </option>
                        <option
                          value="name"
                          selected={input.sort === "name"}
                        >
                          {copy.sortName}
                        </option>
                        <option
                          value="recent"
                          selected={input.sort === "recent"}
                        >
                          {copy.sortRecent}
                        </option>
                      </select>
                    </label>
                    <label class="hosts-filter-field">
                      <span>{copy.signupLabel}</span>
                      <select name="signup">
                        <option
                          value="all"
                          selected={input.signupStatus === "all"}
                        >
                          {copy.signupAll}
                        </option>
                        <option
                          value="open"
                          selected={input.signupStatus === "open"}
                        >
                          {copy.signupOpen}
                        </option>
                        <option
                          value="invite_required"
                          selected={input.signupStatus === "invite_required"}
                        >
                          {copy.signupInvite}
                        </option>
                      </select>
                    </label>
                    <label class="hosts-filter-field">
                      <span>{copy.verificationLabel}</span>
                      <select name="verification">
                        <option
                          value="all"
                          selected={input.verificationStatus === "all"}
                        >
                          {copy.verificationAll}
                        </option>
                        <option
                          value="verified"
                          selected={input.verificationStatus === "verified"}
                        >
                          {copy.verificationVerified}
                        </option>
                        <option
                          value="claimed"
                          selected={input.verificationStatus === "claimed"}
                        >
                          {copy.verificationClaimed}
                        </option>
                        <option
                          value="observed"
                          selected={input.verificationStatus === "observed"}
                        >
                          {copy.verificationObserved}
                        </option>
                      </select>
                    </label>
                    <button type="submit" class="hosts-filter-apply">
                      {copy.apply}
                    </button>
                  </div>
                </details>
              </form>
            </div>

            <DirectoryFilters filters={filters} resetHref="/hosts" />
            {!loadFailed && (
              <div class="directory-results">
                <h2>{copy.count(result.total)}</h2>
                {input.signupStatus !== "open" && (
                  <a
                    class="directory-shortcut"
                    href={hostDirectoryHref(
                      { ...input, signupStatus: "open" },
                      1,
                    )}
                  >
                    {copy.openOnly}
                  </a>
                )}
              </div>
            )}

            {visibleHosts.length === 0
              ? (
                <div class="glass hosts-empty">
                  <p class="text-body">
                    {loadFailed
                      ? copy.loadError
                      : input.query
                      ? copy.noQueryMatch(input.query)
                      : copy.noFilterMatch}
                  </p>
                  {loadFailed && (
                    <a
                      class="nav-btn nav-btn-glass mt-2"
                      href={directoryReturnTo}
                    >
                      {copy.retry}
                    </a>
                  )}
                </div>
              )
              : (
                <div class="hosts-grid">
                  {visibleHosts.map((host) => (
                    <HostCard
                      key={host.host}
                      host={host}
                      copy={copy}
                      returnTo={directoryReturnTo}
                    />
                  ))}
                </div>
              )}
            {pageCount > 1 && (
              <HostPagination
                input={input}
                page={result.page}
                pageCount={pageCount}
                copy={copy}
              />
            )}
            <DirectoryHiddenHostCta copy={copy} account={account} />
          </div>
        </main>
        <Footer variant="compact" />
        <script type="module" src="/hosts-filter-menu.js" />
      </div>
    </div>
  );
});

async function loadHostsResult(
  input: AccountHostDirectoryOptions,
): Promise<AccountHostDirectoryResult> {
  return await listHostsFromAppview(input);
}

interface HostDirectoryInput extends AccountHostDirectoryOptions {
  query: string;
  sort: AccountHostSort;
  signupStatus: HostSignupStatus | "all";
  verificationStatus: HostVerificationStatus | "all";
  page: number;
  pageSize: number;
}

function readDirectoryInput(search: URLSearchParams): HostDirectoryInput {
  return {
    query: search.get("q")?.trim() ?? "",
    sort: readSort(search.get("sort")),
    signupStatus: readSignupStatus(search.get("signup")),
    verificationStatus: readVerificationStatus(search.get("verification")),
    page: readPositiveInteger(search.get("page"), 1),
    pageSize: 24,
  };
}

function readPositiveInteger(value: string | null, fallback: number): number {
  if (value == null || value.trim() === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(1, Math.floor(parsed)) : fallback;
}

function readSort(value: string | null): AccountHostSort {
  if (value === "active") return "accounts";
  return value === "accounts" || value === "name" || value === "recent"
    ? value
    : DEFAULT_ACCOUNT_HOST_SORT;
}

function readSignupStatus(
  value: string | null,
): HostSignupStatus | "all" {
  return value === "open" || value === "invite_required" ? value : "all";
}

function readVerificationStatus(
  value: string | null,
): HostVerificationStatus | "all" {
  return value === "verified" || value === "claimed" || value === "observed"
    ? value
    : "all";
}

function emptyHostResult(
  input: AccountHostDirectoryOptions,
): AccountHostDirectoryResult {
  return {
    hosts: [],
    total: 0,
    page: Math.max(1, input.page ?? 1),
    pageSize: Math.max(1, input.pageSize ?? 24),
    sort: input.sort ?? DEFAULT_ACCOUNT_HOST_SORT,
  };
}

function HostPagination(
  { input, page, pageCount, copy }: {
    input: HostDirectoryInput;
    page: number;
    pageCount: number;
    copy: HostsDirectoryCopy;
  },
) {
  return (
    <nav class="hosts-pagination" aria-label={copy.paginationLabel}>
      {page > 1
        ? (
          <a href={hostDirectoryHref(input, page - 1)} rel="prev">
            ← {copy.previous}
          </a>
        )
        : <span aria-disabled="true">← {copy.previous}</span>}
      <span>{copy.page(page, pageCount)}</span>
      {page < pageCount
        ? (
          <a href={hostDirectoryHref(input, page + 1)} rel="next">
            {copy.next} →
          </a>
        )
        : <span aria-disabled="true">{copy.next} →</span>}
    </nav>
  );
}

function hostDirectoryHref(input: HostDirectoryInput, page: number): string {
  const params = new URLSearchParams();
  if (input.query) params.set("q", input.query);
  if (input.sort !== DEFAULT_ACCOUNT_HOST_SORT) params.set("sort", input.sort);
  if (input.signupStatus !== "all") {
    params.set("signup", input.signupStatus);
  }
  if (input.verificationStatus !== "all") {
    params.set("verification", input.verificationStatus);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/hosts${query ? `?${query}` : ""}`;
}

function activeFilterCount(input: HostDirectoryInput): number {
  return Number(input.sort !== DEFAULT_ACCOUNT_HOST_SORT) +
    Number(input.signupStatus !== "all") +
    Number(input.verificationStatus !== "all");
}

function DirectoryHiddenHostCta(
  { copy, account }: {
    copy: HostsDirectoryCopy;
    account: ReturnType<typeof buildAccountMenuProps>;
  },
) {
  return (
    <aside class="directory-hidden-host-cta">
      <div>
        <h2>{copy.missingHostTitle}</h2>
        <p>{copy.missingHostCopy}</p>
      </div>
      {account.user
        ? (
          <a href="/hosts/claim" class="directory-register-button">
            <span>{copy.claimDetectedHost}</span>
            <span aria-hidden="true">→</span>
          </a>
        )
        : (
          <ContextualSignInLink
            href={detectedHostClaimSigninHref()}
            returnTo="/hosts/claim"
            action="host_claim"
            capabilities={HOST_MANAGEMENT_CAPABILITIES}
            targetName="your account host"
            title="Login with Atmosphere"
            body="Choose the account that will claim and manage this host, including its public profile and images. Host ownership is verified separately after login."
            label={copy.claimDetectedHost}
            className="directory-register-button"
            trailingArrow
            rememberedAccounts={account.rememberedAccounts}
          />
        )}
    </aside>
  );
}

function detectedHostClaimSigninHref(): string {
  return oauthSigninUrl({
    next: "/hosts/claim",
    action: "host_claim",
    capabilities: HOST_MANAGEMENT_CAPABILITIES,
    name: "your account host",
  });
}

type HostsDirectoryCopy = ReturnType<typeof getMessages>["hostsDirectory"];

function HostCard(
  { host, copy, returnTo }: {
    host: AccountHost;
    copy: HostsDirectoryCopy;
    returnTo: string;
  },
) {
  const friendly = hostFriendlyProfile(host);
  const accountCountLabel = host.observedAccountCount > 0
    ? copy.accounts(host.observedAccountCount)
    : null;
  const compactAccountCount = host.observedAccountCount > 0
    ? copy.compactAccountCount(host.observedAccountCount)
    : null;
  const temporarilyUnavailable = accountHostAvailability(host) === "grace";
  return (
    <a
      href={hostDetailHref(host.host, returnTo)}
      class="glass host-card"
    >
      <div class="host-card-top">
        <div class="host-card-identity">
          <HostMark host={host} />
          <div class="host-card-title-block">
            <h2>{host.displayName}</h2>
            {host.profileHandle && (
              <p class="host-card-handle">
                <AtmosphereHandle handle={host.profileHandle} />
              </p>
            )}
            <p class="host-card-domain">
              {hostDirectoryDomain(host)}
            </p>
          </div>
        </div>
        {(compactAccountCount ||
          temporarilyUnavailable) && (
          <div class="host-card-account-summary">
            {compactAccountCount && accountCountLabel && (
              <span
                class="host-card-account-count"
                title={compactAccountCount}
                aria-label={accountCountLabel}
              >
                {compactAccountCount}
              </span>
            )}
            {temporarilyUnavailable && (
              <span class="host-card-unavailable">
                {copy.temporarilyUnavailable}
              </span>
            )}
          </div>
        )}
      </div>
      <p class="host-card-description">{friendly.summary}</p>
      <div class="host-card-footer">
        <div class="host-card-tags" aria-label={copy.factsLabel}>
          <span>{friendly.location}</span>
          <span data-signup={host.signupStatus}>{friendly.signupLabel}</span>
          {hostHasCurrentConformance(host) && (
            <span class="host-card-conformance">
              {copy.compatibilityChecked}
            </span>
          )}
        </div>
        <span class="host-card-view">
          {copy.view}
          <svg
            aria-hidden="true"
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M3 8h10m-4-4 4 4-4 4" />
          </svg>
        </span>
      </div>
    </a>
  );
}
