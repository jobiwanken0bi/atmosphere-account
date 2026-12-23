import { define } from "../utils.ts";
import Nav from "../components/Nav.tsx";
import Footer from "../components/Footer.tsx";
import HostMark from "../components/hosts/HostMark.tsx";
import { buildAccountMenuProps } from "../lib/account-menu-props.ts";
import type {
  AccountHost,
  AccountHostDirectoryOptions,
  AccountHostDirectoryResult,
  AccountHostSort,
  HostSignupStatus,
} from "../lib/account-hosts.ts";
import {
  accountHostAvailability,
  DEFAULT_ACCOUNT_HOST_SORT,
} from "../lib/account-hosts.ts";
import { listHostsFromAppview } from "../lib/appview-client.ts";
import { hostApps } from "../lib/host-catalog.ts";
import {
  hostDirectoryDomain,
  hostSummary,
  isPlaceholderHostDescription,
} from "../lib/host-friendly.ts";
import { hostDetailHref } from "../lib/host-directory-navigation.ts";
import { checkProxyAwareRateLimit } from "../lib/rate-limit.ts";
import { warmPdsServerDescriptions } from "../lib/pds-server-description.ts";
import { getMessages } from "../i18n/mod.ts";
import Sky from "../components/Sky.tsx";

/** Written out, as a plain `spellcheck={false}` never reaches the page. */
const SPELLCHECK_OFF: object = { spellcheck: "false" };
const PAGE_SIZE = 24;
/** The most the directory hands over at once, in whole pages. */
const BATCH_SIZE = PAGE_SIZE * 8;

export default define.page(async function HostsPage(ctx) {
  // Every search asks the database, which logins need too.
  const limited = await checkProxyAwareRateLimit(ctx.req, {
    scope: "host-directory",
    capacity: 120,
  });
  if (!limited.ok) {
    return new Response("Too many requests. Wait a minute, then try again.", {
      status: 429,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "retry-after": String(limited.retryAfter),
      },
    });
  }
  const copy = getMessages(ctx.state.locale).hostsDirectory;
  ctx.state.pageMeta = {
    title: copy.metaTitle,
    description: copy.metaDescription,
    canonicalUrl: new URL("/hosts", ctx.url.origin).href,
  };
  const input = readDirectoryInput(ctx.url.searchParams);
  let loadFailed = false;
  const result = await listUpToPage(input).catch((err) => {
    console.warn("[hosts] appview host list failed:", err);
    loadFailed = true;
    return emptyHostResult(input);
  });
  // Their pages say what their servers say. Ask before anyone opens one.
  void warmPdsServerDescriptions(
    result.hosts.slice(-PAGE_SIZE).map((host) => host.serviceEndpoint),
  );
  const left = result.total - result.page * PAGE_SIZE;
  const returnTo = hostDirectoryHref(input, result.page);
  const account = buildAccountMenuProps(ctx.state);
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} active="hosts" sky />
        <main class="page" id="main-content">
          <header class="page-sky">
            <Sky bank />
            <h1>{copy.headline}</h1>
            <p>{copy.intro}</p>
            <form
              id="host-search"
              class="search"
              method="GET"
              action="/hosts"
              role="search"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
              >
                <circle cx="10" cy="10" r="6.75" />
                <path d="m15.2 15.2 5.3 5.3" />
              </svg>
              <input
                id="hosts-search-input"
                name="q"
                type="search"
                aria-label={copy.searchLabel}
                value={input.query}
                autoComplete="off"
                autoCapitalize="none"
                {...SPELLCHECK_OFF}
                enterKeyHint="search"
                placeholder={copy.searchPlaceholder}
              />
              <button type="submit" class="gel gel-sm">
                {copy.search}
              </button>
            </form>
          </header>

          <div class="page-body">
            {/* What the list came to, read out as it changes while you type. */}
            <p id="host-status" class="sr-only" role="status" />
            {/* static/hosts.js swaps this part, so the page stays where it is. */}
            <div id="host-results">
              {input.signupStatus !== "all" && (
                <input
                  type="hidden"
                  name="signup"
                  value={input.signupStatus}
                  form="host-search"
                />
              )}
              {input.sort !== DEFAULT_ACCOUNT_HOST_SORT && (
                <input
                  type="hidden"
                  name="sort"
                  value={input.sort}
                  form="host-search"
                />
              )}
              <nav class="segments host-scope" aria-label={copy.signupLabel}>
                {([
                  ["all", copy.signupAll],
                  ["open", copy.signupOpen],
                  ["invite_required", copy.signupInvite],
                ] as const).map(([value, label]) => (
                  <a
                    key={value}
                    href={hostDirectoryHref(
                      { ...input, signupStatus: value },
                      1,
                    )}
                    aria-current={input.signupStatus === value
                      ? "true"
                      : undefined}
                  >
                    {label}
                  </a>
                ))}
              </nav>

              {!loadFailed && result.total > 0 && (
                <div class="host-count">
                  <h2 class="list-title">
                    {input.query
                      ? (result.close ? copy.closeMatches : copy.matches)(
                        result.total,
                        input.query,
                      )
                      : copy.count(result.total)}
                  </h2>
                  {input.query && (
                    <a href={hostDirectoryHref({ ...input, query: "" }, 1)}>
                      {copy.clearSearch}
                    </a>
                  )}
                  {result.total > 1 && (
                    <nav
                      class="segments segments-sm"
                      aria-label={copy.sortLabel}
                    >
                      {([
                        [
                          DEFAULT_ACCOUNT_HOST_SORT,
                          input.query ? copy.sortBest : copy.sortRecommended,
                        ],
                        ["name", copy.sortName],
                      ] as const).map(([value, label]) => (
                        <a
                          key={value}
                          href={hostDirectoryHref({ ...input, sort: value }, 1)}
                          aria-current={(input.sort === "name") ===
                              (value === "name")
                            ? "true"
                            : undefined}
                        >
                          {label}
                        </a>
                      ))}
                    </nav>
                  )}
                </div>
              )}

              {result.hosts.length === 0
                ? (
                  <div class="empty" role={loadFailed ? "alert" : undefined}>
                    <p>
                      {loadFailed
                        ? copy.loadError
                        : input.query
                        ? copy.noQueryMatch(input.query)
                        : copy.noFilterMatch}
                    </p>
                    <a
                      class="gel gel-silver"
                      href={loadFailed ? returnTo : "/hosts"}
                    >
                      {loadFailed ? copy.retry : copy.showAll}
                    </a>
                  </div>
                )
                : (
                  <ul class="host-list">
                    {result.hosts.map((host, index) => (
                      <HostRow
                        key={host.host}
                        host={host}
                        copy={copy}
                        returnTo={returnTo}
                        newest={index > 0 &&
                          index === (result.page - 1) * PAGE_SIZE}
                        lazy={index >= 8}
                      />
                    ))}
                  </ul>
                )}
              {left > 0 && (
                <p class="host-more">
                  <a
                    href={`${hostDirectoryHref(input, result.page + 1)}#more`}
                    rel="next"
                    data-loading={copy.loadingMore}
                  >
                    {copy.showMore(Math.min(left, PAGE_SIZE))}
                  </a>
                  <span>
                    {copy.showing(result.page * PAGE_SIZE, result.total)}
                  </span>
                </p>
              )}
            </div>

            <aside class="list missing-host">
              <div class="cell">
                <div class="cell-main">
                  <h2>{copy.missingHostTitle}</h2>
                  <small>{copy.missingHostCopy}</small>
                </div>
                <a href="/hosts/claim" class="gel gel-silver">
                  {copy.claimDetectedHost}
                </a>
              </div>
            </aside>
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
});

interface HostDirectoryInput extends AccountHostDirectoryOptions {
  query: string;
  sort: AccountHostSort;
  signupStatus: HostSignupStatus | "all";
  page: number;
  pageSize: number;
}

function readDirectoryInput(search: URLSearchParams): HostDirectoryInput {
  const signup = search.get("signup");
  const page = Number(search.get("page") || 1);
  return {
    query: search.get("q")?.trim() ?? "",
    sort: search.get("sort") === "name" ? "name" : DEFAULT_ACCOUNT_HOST_SORT,
    signupStatus: signup === "open" || signup === "invite_required"
      ? signup
      : "all",
    page: Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1,
    pageSize: PAGE_SIZE,
  };
}

/** Every host up to and including this page, so the list can grow in place. */
async function listUpToPage(
  input: HostDirectoryInput,
): Promise<AccountHostDirectoryResult> {
  const wanted = input.page * PAGE_SIZE;
  const batch = (page: number) =>
    listHostsFromAppview({
      ...input,
      page,
      pageSize: Math.min(wanted, BATCH_SIZE),
    });
  const first = await batch(1);
  const batches = Math.ceil(Math.min(wanted, first.total) / BATCH_SIZE);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, batches - 1) }, (_, i) => batch(i + 2)),
  );
  return {
    ...first,
    hosts: [first, ...rest].flatMap(({ hosts }) => hosts).slice(0, wanted),
    page: Math.max(1, Math.min(input.page, Math.ceil(first.total / PAGE_SIZE))),
    pageSize: PAGE_SIZE,
  };
}

function emptyHostResult(
  input: HostDirectoryInput,
): AccountHostDirectoryResult {
  return {
    hosts: [],
    total: 0,
    page: input.page,
    pageSize: input.pageSize,
    sort: input.sort,
  };
}

function hostDirectoryHref(input: HostDirectoryInput, page: number): string {
  const params = new URLSearchParams();
  if (input.query) params.set("q", input.query);
  if (input.sort !== DEFAULT_ACCOUNT_HOST_SORT) params.set("sort", input.sort);
  if (input.signupStatus !== "all") params.set("signup", input.signupStatus);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/hosts${query ? `?${query}` : ""}`;
}

type HostsDirectoryCopy = ReturnType<typeof getMessages>["hostsDirectory"];

function HostRow(
  { host, copy, returnTo, newest, lazy }: {
    host: AccountHost;
    copy: HostsDirectoryCopy;
    returnTo: string;
    /** The first one added by "Show More", for browsers without JavaScript. */
    newest: boolean;
    /** Whether its logo can wait until it's scrolled to. */
    lazy: boolean;
  },
) {
  const href = hostDetailHref(host.host, returnTo);
  const location = host.dataLocation?.trim();
  const apps = hostApps(host.host);
  const domain = hostDirectoryDomain(host);
  // Every card keeps each of these in the same place, whatever it's missing.
  const down = accountHostAvailability(host) === "grace";
  return (
    <li class="host-row">
      {newest && <i id="more" />}
      <HostMark host={host} size="3.5rem" lazy={lazy} small />
      <h3>
        <a href={href}>{host.displayName}</a>
        {host.verificationStatus !== "observed" && (
          <span class="tick" role="img" aria-label={copy.managed} />
        )}
      </h3>
      <p class="host-row-domain">
        {host.displayName !== domain && <span>{domain}</span>}
        {host.observedAccountCount > 0 && (
          <span>{copy.compactAccounts(host.observedAccountCount)}</span>
        )}
      </p>
      <p
        class="host-row-about"
        data-empty={isPlaceholderHostDescription(host.description)}
      >
        {hostSummary(host)}
      </p>
      <p class="host-row-facts">
        <span class="light" data-signup={down ? "down" : host.signupStatus}>
          {down ? copy.temporarilyUnavailable : (
            <>
              <span class="sr-only">{copy.signupSlot}</span>
              {copy.signupShort[host.signupStatus]}
            </>
          )}
        </span>
        {location && <span class="pin">{location}</span>}
        {apps.length > 0 && (
          <a
            class={apps.length === 1 ? "app-tag app-tag-out" : "app-tag"}
            href={apps.length === 1 ? apps[0].url : `${href}#apps`}
            aria-label={apps.length === 1
              ? copy.appOnStore(apps[0].name)
              : copy.appsOnStore(apps.length, host.displayName)}
          >
            {apps.length === 1 ? copy.app : copy.apps(apps.length)}
          </a>
        )}
      </p>
    </li>
  );
}
