import { define } from "../utils.ts";
import Nav from "../components/Nav.tsx";
import Footer from "../components/Footer.tsx";
import HostMark from "../components/hosts/HostMark.tsx";
import { hostResults } from "../components/hosts/host-results.tsx";
import HostSearch from "../islands/HostSearch.tsx";
import { buildAccountMenuProps } from "../lib/account-menu-props.ts";
import type {
  AccountHost,
  AccountHostDirectoryResult,
} from "../lib/account-hosts.ts";
import { accountHostAvailability } from "../lib/account-hosts.ts";
import { listHostsFromAppview } from "../lib/appview-client.ts";
import { hostApps } from "../lib/host-catalog.ts";
import {
  hostDirectoryDomain,
  hostSummary,
  isPlaceholderHostDescription,
} from "../lib/host-friendly.ts";
import {
  hostDetailHref,
  hostDirectoryHref,
  type HostDirectoryView,
  HOSTS_PER_PAGE,
  readHostDirectoryView,
} from "../lib/host-directory-navigation.ts";
import { accountHostSearchText } from "../lib/host-search.ts";
import { checkProxyAwareRateLimit } from "../lib/rate-limit.ts";
import { warmPdsServerDescriptions } from "../lib/pds-server-description.ts";
import { getMessages } from "../i18n/mod.ts";
import Sky from "../components/Sky.tsx";

/** Written out, as a plain `spellcheck={false}` never reaches the page. */
const SPELLCHECK_OFF: object = { spellcheck: "false" };
/** The most the directory hands over at once, in whole pages. */
const BATCH_SIZE = HOSTS_PER_PAGE * 8;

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
    result.hosts.map((host) => host.serviceEndpoint),
  );
  // The page keeps all of them to search as you type, so say what's in each.
  const isEveryHost = !input.query &&
    result.page * HOSTS_PER_PAGE >= result.total;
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
            {/* The page swaps this part, so it stays where it is. */}
            <div id="host-results">
              {hostResults({
                view: input,
                copy,
                // The count can include hosts that a later check left out.
                total: result.hosts.length && result.total,
                page: result.page,
                close: result.close,
                failed: loadFailed,
                rows: result.hosts.map((host, index) => (
                  <HostRow
                    key={host.host}
                    host={host}
                    copy={copy}
                    returnTo={returnTo}
                    newest={index > 0 &&
                      index === (result.page - 1) * HOSTS_PER_PAGE}
                    lazy={index >= 8}
                    searchable={isEveryHost}
                  />
                )),
              })}
            </div>
            <HostSearch />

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

interface HostDirectoryInput extends HostDirectoryView {
  page: number;
}

function readDirectoryInput(search: URLSearchParams): HostDirectoryInput {
  const page = Number(search.get("page") || 1);
  return {
    ...readHostDirectoryView(search),
    page: Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1,
  };
}

/** Every host up to and including this page, so the list can grow in place. */
async function listUpToPage(
  input: HostDirectoryInput,
): Promise<AccountHostDirectoryResult> {
  const wanted = input.page * HOSTS_PER_PAGE;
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
    page: Math.max(
      1,
      Math.min(input.page, Math.ceil(first.total / HOSTS_PER_PAGE)),
    ),
    pageSize: HOSTS_PER_PAGE,
  };
}

function emptyHostResult(
  input: HostDirectoryInput,
): AccountHostDirectoryResult {
  return {
    hosts: [],
    total: 0,
    page: input.page,
    pageSize: HOSTS_PER_PAGE,
    sort: input.sort,
  };
}

type HostsDirectoryCopy = ReturnType<typeof getMessages>["hostsDirectory"];

function HostRow(
  { host, copy, returnTo, newest, lazy, searchable }: {
    host: AccountHost;
    copy: HostsDirectoryCopy;
    returnTo: string;
    /** The first one added by "Show More", for browsers without JavaScript. */
    newest: boolean;
    /** Whether its logo can wait until it's scrolled to. */
    lazy: boolean;
    /** Whether the page will look for it in here, with every other host. */
    searchable: boolean;
  },
) {
  const href = hostDetailHref(host.host, returnTo);
  const location = host.dataLocation?.trim();
  const apps = hostApps(host.host);
  const domain = hostDirectoryDomain(host);
  // Every card keeps each of these in the same place, whatever it's missing.
  const down = accountHostAvailability(host) === "grace";
  return (
    <li
      class="host-row"
      data-search={searchable
        ? JSON.stringify(accountHostSearchText(host))
        : undefined}
    >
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
