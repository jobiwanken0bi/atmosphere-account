import type { PageProps } from "fresh";
import { define, type State } from "../../utils.ts";
import SkyScreen from "../../components/SkyScreen.tsx";
import AtmosphereHandle from "../../components/AtmosphereHandle.tsx";
import HostMark from "../../components/hosts/HostMark.tsx";
import { buildAccountMenuProps } from "../../lib/account-menu-props.ts";
import {
  proxyAppviewPageResponse,
  stagingManagedHosts,
} from "../../lib/appview-client.ts";
import { getLoginAppProfileForOwner } from "../../lib/atmosphere-login.ts";
import {
  type AccountHost,
  type AccountHostClaimRecovery,
  getAccountHost,
  listManagedAccountHosts,
  listPendingAccountHostClaimRecoveriesForDid,
} from "../../lib/account-hosts.ts";
import { hostAccountSettingsUrl } from "../../lib/host-account-routing.ts";
import { signinFallbackHref } from "../../islands/SignInForm.tsx";
import { normalizeSignInHandleHint } from "../../lib/signin-handle.ts";

/** Everything the account logged in here runs. The address is older than the
 * page: links to /account are everywhere. */
export const handler = define.handlers({
  async GET(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      (err) => appviewUnavailable("manage page", err),
    );
    if (proxied) return proxied;
    if (!ctx.state.user) {
      return new Response(null, {
        status: 303,
        headers: {
          location: manageLoginHref(ctx.url.searchParams.get("handle")),
          "cache-control": "no-store",
        },
      });
    }
    return ctx.render(await ManagePage(ctx));
  },
});

export function manageLoginHref(handle: string | null): string {
  const href = signinFallbackHref({ returnTo: "/account", action: "account" });
  const hint = normalizeSignInHandleHint(handle);
  return hint ? `${href}&${new URLSearchParams({ handle: hint })}` : href;
}

function appviewUnavailable(scope: string, err: unknown): Response {
  console.error(`[appview] ${scope} proxy failed:`, err);
  return new Response("This page is temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}

async function ManagePage(ctx: PageProps<unknown, State>) {
  const account = buildAccountMenuProps(ctx.state);
  const user = ctx.state.user!;
  const lives = account.accountHost;
  let incomplete = false;
  const missing = <T,>(instead: T) => (): T => {
    incomplete = true;
    return instead;
  };
  const [own, app, takeovers, home, copied] = await Promise.all([
    listManagedAccountHosts(user.did, { onUnchecked: missing(undefined) })
      .catch(missing([])),
    getLoginAppProfileForOwner(user.did).catch(missing(null)),
    listPendingAccountHostClaimRecoveriesForDid(user.did).catch(missing([])),
    lives ? getAccountHost(lives.host).catch(() => null) : null,
    stagingManagedHosts(user.did).catch(missing([])),
  ]);
  const owned = new Set(own.map((host) => host.host));
  const hosts = [...own, ...copied.filter((host) => !owned.has(host.host))];
  return (
    <SkyScreen account={account}>
      <ManageLists
        user={user}
        pictureUrl={account.avatarUrl}
        hosts={hosts}
        appName={app?.name ?? null}
        takeovers={takeovers}
        incomplete={incomplete}
        hostedBy={lives
          ? {
            name: home?.displayName ?? lives.displayName,
            settingsUrl: hostAccountSettingsUrl(home ?? lives),
          }
          : null}
      />
    </SkyScreen>
  );
}

export default define.page(ManagePage);

interface ManageListsProps {
  user: { did: string; handle: string };
  pictureUrl: string | null;
  hosts: AccountHost[];
  appName: string | null;
  takeovers: AccountHostClaimRecovery[];
  hostedBy: { name: string; settingsUrl: string | null } | null;
  /** Something couldn't be looked up, so an empty list proves nothing. */
  incomplete?: boolean;
}

export function ManageLists(
  {
    user,
    pictureUrl,
    hosts,
    appName,
    takeovers,
    hostedBy,
    incomplete = false,
  }: ManageListsProps,
) {
  const managed = new Set(hosts.map((host) => host.host));
  const waiting = takeovers.filter((takeover) =>
    takeover.requesterDid === user.did && !managed.has(takeover.host)
  );
  return (
    <div class="screen-body">
      <h1>Manage</h1>
      {incomplete && (
        <p class="notice" role="status">
          We couldn’t load everything you run. Try again in a moment.
        </p>
      )}
      {!incomplete && hosts.length === 0 && waiting.length === 0 && !appName &&
        (
          <p class="screen-intro">
            <AtmosphereHandle handle={user.handle} />{" "}
            doesn’t run anything here yet.
          </p>
        )}

      <h2 class="list-title">Your Hosts</h2>
      <ul class="list" id="managed-profiles">
        {hosts.map((host) => (
          <ManagedHostRow
            key={host.host}
            host={host}
            takeover={takeovers.find((takeover) =>
              takeover.host === host.host && takeover.requesterDid !== user.did
            )}
          />
        ))}
        {waiting.map((takeover) => (
          <li key={takeover.id}>
            <a class="cell cell-go" href={claimHref(takeover.host)}>
              <span class="cell-main">
                {takeover.host}
                <small>
                  {reviewIsOver(takeover)
                    ? `The review is over. Finish by ${
                      formatDay(takeover.expiresAt)
                    }.`
                    : `In review until ${
                      formatDay(takeover.eligibleAt)
                    }. Come back then to finish.`}
                </small>
              </span>
            </a>
          </li>
        ))}
        <li>
          <a class="cell cell-go" href="/hosts/claim">
            <span class="cell-main">
              {hosts.length > 0 ? "Claim Another Host" : "Claim Your Host"}
              {hosts.length === 0 && (
                <small>Run a host? Take charge of its page.</small>
              )}
            </span>
          </a>
        </li>
      </ul>

      <h2 class="list-title">Your App</h2>
      <div class="list">
        <a class="cell cell-go" href="/account/developer/apps">
          <span class="cell-main">
            Login with Atmosphere
            <small>Let people log in to your app with their account.</small>
          </span>
          <span class="cell-value">{appName ?? "Set Up"}</span>
        </a>
      </div>

      <h2 class="list-title">Logged In As</h2>
      <div class="list">
        <div class="cell">
          <span
            class="acct-portrait"
            style={{ "--s": "2.9rem" }}
            data-initial={user.handle.slice(0, 1)}
            aria-hidden="true"
          >
            <b>{user.handle.slice(0, 1).toUpperCase()}</b>
            {pictureUrl && (
              <img
                src={pictureUrl}
                alt=""
                decoding="async"
                width={80}
                height={80}
              />
            )}
          </span>
          <span class="cell-main">
            <AtmosphereHandle handle={user.handle} />
            {hostedBy && <small>Hosted by {hostedBy.name}</small>}
          </span>
        </div>
        {hostedBy?.settingsUrl && (
          <a
            class="cell cell-out"
            href={hostedBy.settingsUrl}
            rel="noopener noreferrer"
          >
            <span class="cell-main">
              Manage Connected Apps
              <small>Opens your account at {hostedBy.name}.</small>
            </span>
          </a>
        )}
        <form method="post" action="/oauth/add-account">
          <button type="submit" class="cell cell-go">
            <span class="cell-main">Use Another Account</span>
          </button>
        </form>
        <form
          method="post"
          action={`/oauth/logout?everywhere=${encodeURIComponent(user.did)}`}
        >
          <button type="submit" class="cell">
            <span class="cell-main">
              Log Out on All Devices
              <small>Only from this site. Your apps stay logged in.</small>
            </span>
          </button>
        </form>
      </div>
      {hostedBy && !hostedBy.settingsUrl && (
        <p class="list-note">
          {hostedBy.name} looks after your password, devices and connected apps.
        </p>
      )}

      <form method="post" action="/oauth/logout" class="acct-log-out">
        <button type="submit" class="gel gel-silver gel-block">
          Log Out
        </button>
      </form>
    </div>
  );
}

function ManagedHostRow(
  { host, takeover }: {
    host: AccountHost;
    takeover?: AccountHostClaimRecovery;
  },
) {
  return (
    <li>
      <a
        class="cell cell-go"
        href={takeover
          ? claimHref(host.host)
          : `/hosts/${encodeURIComponent(host.host)}/manage`}
      >
        <HostMark host={host} size="2.9rem" small />
        <span class="cell-main">
          {host.displayName}
          {takeover
            ? (
              <small class="acct-warning">
                {reviewIsOver(takeover)
                  ? "Someone else can take this host over now. Verify it with DNS to keep it."
                  : `Someone else proved they control this domain. Verify it with DNS by ${
                    formatDay(takeover.eligibleAt)
                  } to keep it.`}
              </small>
            )
            : host.displayName !== host.host && <small>{host.host}</small>}
        </span>
      </a>
    </li>
  );
}

function claimHref(host: string): string {
  return `/hosts/${encodeURIComponent(host)}/claim`;
}

function reviewIsOver(takeover: AccountHostClaimRecovery): boolean {
  return takeover.eligibleAt <= Date.now();
}

function formatDay(ms: number): string {
  return new Intl.DateTimeFormat("en", { month: "long", day: "numeric" })
    .format(ms);
}
