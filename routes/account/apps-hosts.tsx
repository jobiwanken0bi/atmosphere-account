import Nav from "../../components/Nav.tsx";
import Footer from "../../components/Footer.tsx";
import HostMark from "../../components/hosts/HostMark.tsx";
import { define } from "../../utils.ts";
import { buildAccountMenuProps } from "../../lib/account-menu-props.ts";
import {
  type AccountHost,
  listManagedAccountHosts,
} from "../../lib/account-hosts.ts";
import { getLoginAppProfileForOwner } from "../../lib/atmosphere-login.ts";
import {
  type DirectoryEntityAppLink,
  listDirectoryEntityLinksForHost,
} from "../../lib/directory-entity-links.ts";
import { proxyAppviewPageResponse } from "../../lib/appview-client.ts";

interface AppsHostsPageProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  hosts: AccountHost[];
  hostLinks: Record<string, DirectoryEntityAppLink[]>;
  loginName: string | null;
}

export const handler = define.handlers({
  async GET(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      (error) => appviewUnavailable(error),
    );
    if (proxied) return proxied;
    const user = ctx.state.user;
    if (!user) return redirectToSignin(ctx.url);
    try {
      const [identity, hosts] = await Promise.all([
        getLoginAppProfileForOwner(user.did),
        listManagedAccountHosts(user.did),
      ]);
      if (!hosts.length) {
        return redirect(identity ? "/account/developer/apps" : "/account");
      }
      const links = await Promise.all(
        hosts.map(async (host) =>
          [host.host, await listDirectoryEntityLinksForHost(host.host)] as const
        ),
      );
      return ctx.render(
        <AppsHostsPage
          account={buildAccountMenuProps(ctx.state)}
          hosts={hosts}
          hostLinks={Object.fromEntries(links)}
          loginName={identity?.name ?? null}
        />,
      );
    } catch (error) {
      return appviewUnavailable(error);
    }
  },
});

export function AppsHostsPage(props: AppsHostsPageProps) {
  const { account, hosts, hostLinks, loginName } = props;
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main class="account-products-section" id="main-content">
          <div class="container account-products-container">
            <a href="/account" class="text-link-button">
              ← Back to account home
            </a>
            <header class="account-products-head">
              <p class="text-eyebrow">Account management</p>
              <h1>Manage account hosts</h1>
              <p>{countLabel(hosts.length, "host")} managed by this account</p>
            </header>
            {hosts.length > 0 && (
              <section class="glass account-products-group" id="managed-hosts">
                <div class="account-products-group-head">
                  <div>
                    <p class="text-eyebrow">Account hosts</p>
                    <h2>Host profiles</h2>
                    <p>
                      The public profiles for account hosts managed by this
                      account.
                    </p>
                  </div>
                </div>
                <div class="account-products-grid account-products-grid--single">
                  {hosts.map((host) => (
                    <ManagedHostCard
                      key={host.host}
                      host={host}
                      links={hostLinks[host.host] ?? []}
                    />
                  ))}
                </div>
              </section>
            )}

            {loginName && (
              <section class="glass account-products-group">
                <div class="account-products-group-head">
                  <div>
                    <p class="text-eyebrow">Developer settings</p>
                    <h2>Login with Atmosphere</h2>
                    <p>
                      Manage the login identity, client IDs and return URLs for
                      {" "}
                      {loginName}.
                    </p>
                  </div>
                  <a
                    href="/account/developer/apps"
                    class="profile-form-button-secondary"
                  >
                    Developer settings
                  </a>
                </div>
              </section>
            )}
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

export function ManagedHostCard(
  { host, links }: { host: AccountHost; links: DirectoryEntityAppLink[] },
) {
  const positiveLinks = links.filter((link) =>
    link.relationship !== "host_only"
  );
  const connectedLinks = positiveLinks.filter((link) =>
    link.status === "verified"
  );
  const pendingLinks = positiveLinks.filter((link) =>
    link.status === "pending"
  );
  return (
    <article class="account-product-card account-product-card--single-profile">
      <div class="account-product-card-content">
        <div class="account-product-card-heading">
          <HostMark host={host} />
          <div>
            <h3>{host.displayName}</h3>
            <span>{host.host}</span>
          </div>
        </div>
        <div class="account-product-badges">
          <span>Account host</span>
          {connectedLinks.length > 0 && (
            <span>{countLabel(connectedLinks.length, "connected app")}</span>
          )}
          {pendingLinks.length > 0 && (
            <span>{countLabel(pendingLinks.length, "pending app")}</span>
          )}
        </div>
        {connectedLinks.length > 0 && (
          <p class="account-product-links">
            {connectedLinks.map((link) => link.appName).join(", ")}
          </p>
        )}
        {pendingLinks.length > 0 && (
          <p class="account-product-links">
            Pending: {pendingLinks.map((link) => link.appName).join(", ")}
          </p>
        )}
      </div>
      <div class="account-product-actions">
        <a href={`/hosts/${encodeURIComponent(host.host)}`}>View profile</a>
        <a
          class="account-product-action--primary"
          href={`/hosts/${encodeURIComponent(host.host)}/manage`}
        >
          Manage host
        </a>
        <a href={`/hosts/${encodeURIComponent(host.host)}/manage/apps`}>
          App connections
        </a>
      </div>
    </article>
  );
}

function countLabel(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? "" : "s"}`;
}

export function redirect(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location, "cache-control": "no-store" },
  });
}

function redirectToSignin(url: URL): Response {
  const returnTo = `${url.pathname}${url.search}`;
  return redirect(`/signin?next=${encodeURIComponent(returnTo)}`);
}

function appviewUnavailable(_error: unknown): Response {
  console.error("[appview] apps and hosts unavailable");
  return new Response("Host settings are temporarily unavailable.", {
    status: 503,
    headers: { "cache-control": "no-store" },
  });
}
