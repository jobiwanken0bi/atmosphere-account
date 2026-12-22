import { define } from "../../utils.ts";
import Nav from "../../components/Nav.tsx";
import Footer from "../../components/Footer.tsx";
import Sky from "../../components/Sky.tsx";
import { WindowBack, WindowBar } from "../../components/SkyFrame.tsx";
import HostMark from "../../components/hosts/HostMark.tsx";
import BskyIcon from "../../components/icons/BskyIcon.tsx";
import WebsiteIcon from "../../components/icons/WebsiteIcon.tsx";
import { breakAtDots } from "../../components/break-at-dots.tsx";
import ContextualSignInLink from "../../islands/ContextualSignInLink.tsx";
import ShareButton from "../../islands/ShareButton.tsx";
import {
  accountCreationFallbackHref,
  createAccountHostHref,
  signinFallbackHref,
} from "../../islands/SignInForm.tsx";
import { readSignInAuthorizationRequest } from "../signin.tsx";
import {
  buildHostSocialPageMeta,
  HOST_SOCIAL_DESCRIPTION,
} from "../../lib/host-social-card.ts";
import { buildAccountMenuProps } from "../../lib/account-menu-props.ts";
import {
  type AccountHost,
  accountHostAvailability,
  type AccountHostClaim,
  verifiedAccountHostOwnerDid,
} from "../../lib/account-hosts.ts";
import { getHostDetailFromAppview } from "../../lib/appview-client.ts";
import {
  type CreateAccountHostOption,
  createAccountOptionForHost,
  hostSignupPage,
} from "../../lib/create-account-hosts.ts";
import {
  hostAccountSettingsUrl,
  hostWebsiteUrl,
} from "../../lib/host-account-routing.ts";
import { hostApps } from "../../lib/host-catalog.ts";
import {
  hostDirectoryDomain,
  hostSummary,
  signupFriendlyDetail,
  signupFriendlyLabel,
} from "../../lib/host-friendly.ts";
import {
  type PdsServerDescription,
  pdsServerDescriptionForAccountHost,
  pdsServerDescriptionForPage,
} from "../../lib/pds-server-description.ts";
import { trustedRequestOrigin } from "../../lib/atmosphere-origins.ts";
import { hostHasCurrentConformance } from "../../lib/host-conformance.ts";
import {
  normalizeHostDirectoryReturnTo,
} from "../../lib/host-directory-navigation.ts";
import type { OAuthCapability } from "../../lib/oauth-scopes.ts";
import { getMessages, type Messages } from "../../i18n/mod.ts";
import {
  HOST_MANAGEMENT_CAPABILITIES,
  isAccountCreationAction,
  type OAuthAction,
  oauthSigninUrl,
} from "../../lib/oauth-action.ts";

export const handler = define.handlers({
  async GET(ctx) {
    const hostId = decodeURIComponent(ctx.params.host).toLowerCase();
    const { host, claim } = await getHostDetailFromAppview(hostId).catch(
      (err) => {
        console.warn("[host] appview host detail failed:", err);
        return { host: null, claim: null };
      },
    );
    const publicOrigin = trustedRequestOrigin(ctx.url, ctx.req.headers);
    const hostPageMeta = host
      ? buildHostSocialPageMeta({
        host: host.host,
        name: host.displayName,
        publicOrigin,
      })
      : null;
    const shareUrl = hostPageMeta
      ? hostPageMeta.canonicalUrl
      : new URL(ctx.url.pathname, publicOrigin).href;
    if (hostPageMeta) ctx.state.pageMeta = hostPageMeta;
    const [pdsDescription, signup] = await Promise.all([
      pdsServerDescriptionForPage(host?.serviceEndpoint),
      host
        ? createAccountOptionForHost(host.host).catch((err) => {
          console.warn("[host] sign-up lookup failed:", err);
          return null;
        })
        : null,
    ]);
    const verifiedOwnerDid = host && claim
      ? await verifiedAccountHostOwnerDid(host, claim).catch(() => null)
      : null;
    return ctx.render(
      <HostDetailPage
        asked={hostId}
        host={host}
        claim={claim}
        pdsDescription={host
          ? pdsServerDescriptionForAccountHost(host.host, pdsDescription)
          : null}
        signup={signup}
        directoryCopy={getMessages(ctx.state.locale).hostsDirectory}
        claimed={ctx.url.searchParams.get("claimed") === "1"}
        managed={ctx.url.searchParams.get("managed") === "1"}
        backHref={normalizeHostDirectoryReturnTo(
          ctx.url.searchParams.get("from"),
        )}
        creating={readCreateScreen(ctx.url.searchParams.get("from"))}
        account={buildAccountMenuProps(ctx.state)}
        verifiedOwnerDid={verifiedOwnerDid}
        shareUrl={shareUrl}
      />,
      { status: host ? 200 : 404 },
    );
  },
});

interface CreateScreen {
  href: string;
  /** What the new account is for, as `createAccountHostHref` takes it. */
  purpose: [
    returnTo?: string,
    intent?: "user" | "project",
    capabilities?: readonly OAuthCapability[],
    action?: OAuthAction,
    targetName?: string,
  ];
}

/** People partway through creating an account go back to exactly that. Only a
 * create screen we'd have served ourselves counts. */
export function readCreateScreen(from: string | null): CreateScreen | null {
  if (!from?.startsWith("/signin?")) return null;
  try {
    const request = readSignInAuthorizationRequest(
      new URL(from, "https://atmosphere.invalid"),
    );
    if (
      request.requestedMode !== "create" || request.continuation ||
      !isAccountCreationAction(request.action)
    ) return null;
    const { intent, capabilities, action } = request;
    const returnTo = request.next ?? undefined;
    const targetName = request.targetName ?? undefined;
    return {
      href: accountCreationFallbackHref(
        signinFallbackHref({
          returnTo,
          intent,
          capabilities,
          action,
          targetName,
        }),
      ),
      purpose: [returnTo, intent, capabilities, action, targetName],
    };
  } catch {
    return null;
  }
}

/** Small and personal hosts aren't listed, so start the search for them. */
function claimSearchHref(domain: string): string {
  return /^[a-z0-9.-]+\.[a-z0-9-]+$/.test(domain)
    ? `/hosts/claim?${new URLSearchParams({ domain })}`
    : "/hosts/claim";
}

function HostDetailPage(
  {
    asked,
    host,
    claim,
    pdsDescription,
    signup,
    directoryCopy,
    claimed,
    managed,
    backHref,
    creating,
    account,
    verifiedOwnerDid,
    shareUrl,
  }: {
    asked: string;
    host: AccountHost | null;
    claim: AccountHostClaim | null;
    pdsDescription: PdsServerDescription | null;
    signup: CreateAccountHostOption | null;
    directoryCopy: Messages["hostsDirectory"];
    claimed: boolean;
    managed: boolean;
    backHref: string;
    creating: CreateScreen | null;
    account: ReturnType<typeof buildAccountMenuProps>;
    verifiedOwnerDid: string | null;
    shareUrl: string;
  },
) {
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} active="hosts" sky />
        <main class="page page-screen page-wallpaper" id="main-content">
          <Sky />
          <article class="screen screen-wide host-window">
            <WindowBar
              navigation={
                <WindowBack
                  href={creating?.href ?? backHref}
                  label={creating ? "Back to Create Account" : "Back to Hosts"}
                  text={creating ? "Back" : "Hosts"}
                />
              }
            >
              {host && (
                <ShareButton
                  url={shareUrl}
                  title={host.displayName}
                  text={HOST_SOCIAL_DESCRIPTION}
                  copy={{
                    button: "Share",
                    copyLink: "Copy Link",
                    copied: "Copied",
                    copyFailed: "Couldn’t copy",
                  }}
                />
              )}
            </WindowBar>
            {host
              ? (
                <HostDetails
                  host={host}
                  claim={claim}
                  pds={pdsDescription}
                  signup={signup}
                  creating={creating}
                  copy={directoryCopy}
                  claimed={claimed}
                  managed={managed}
                  account={account}
                  verifiedOwnerDid={verifiedOwnerDid}
                />
              )
              : (
                <div class="screen-body">
                  <div class="screen-hero">
                    <h1>This host isn’t listed.</h1>
                    <p>
                      Check the address, or look through the ones that are.
                    </p>
                  </div>
                  <a class="gel gel-block" href="/hosts">Show All Hosts</a>
                  <h2 class="list-title">Do You Run It?</h2>
                  <div class="list">
                    <a class="cell cell-go" href={claimSearchHref(asked)}>
                      <span class="cell-main">Claim Your Host</span>
                    </a>
                  </div>
                </div>
              )}
          </article>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

function HostDetails(
  {
    host,
    claim,
    pds,
    signup,
    creating,
    copy,
    claimed,
    managed,
    account,
    verifiedOwnerDid,
  }: {
    host: AccountHost;
    claim: AccountHostClaim | null;
    pds: PdsServerDescription | null;
    signup: CreateAccountHostOption | null;
    creating: CreateScreen | null;
    copy: Messages["hostsDirectory"];
    claimed: boolean;
    managed: boolean;
    account: ReturnType<typeof buildAccountMenuProps>;
    verifiedOwnerDid: string | null;
  },
) {
  const joining = hostSignupSummary(host, pds);
  const location = host.dataLocation?.trim();
  const apps = hostApps(host.host);
  const domain = hostDirectoryDomain(host);
  // The same way in as the Create Account screen, or the host's own page.
  const direct = signup?.oauthAccountCreation === true;
  const website = hostWebsiteUrl(host);
  const page = hostSignupPage(host);
  // A homepage alone isn't a separate signup destination.
  const signupPage = page && new URL(page).href !== website ? page : null;
  const signupHref = direct
    ? createAccountHostHref(signup, ...(creating?.purpose ?? []))
    : signupPage;
  const inviteOnly = signup?.signupStatus === "invite_required" ||
    host.signupStatus === "invite_required" ||
    pds?.inviteCodeRequired === true;
  const handleEndings = (pds?.availableUserDomains ?? []).slice(0, 4).map((
    ending,
  ) => `@you.${ending.replace(/^\./, "")}`);
  const links = [
    ["Manage Your Account", hostAccountSettingsUrl(host)],
    ["Sign-Up Page", direct ? signupPage : null],
    ["Help", host.supportUrl],
    ["Terms", pds?.termsOfServiceUrl],
    ["Privacy", pds?.privacyPolicyUrl],
  ].filter((link): link is [string, string] => Boolean(link[1]));
  const bskyHandle = host.bskyProfileVisible ? host.profileHandle : null;
  return (
    <div class="screen-body">
      {managed && (
        <p class="notice notice-good" role="status">Your changes are saved.</p>
      )}
      <header class="product">
        <HostMark host={host} size="6.2rem" />
        <div class="product-identity">
          <h1>
            {host.displayName === domain
              ? breakAtDots(domain)
              : host.displayName}
          </h1>
          {host.displayName !== domain && (
            <p class="product-domain">{breakAtDots(domain)}</p>
          )}
          {host.observedAccountCount > 0 && (
            <p
              class="product-count"
              title={copy.accounts(host.observedAccountCount)}
            >
              {copy.compactAccounts(host.observedAccountCount)}
            </p>
          )}
          {accountHostAvailability(host) === "grace" && (
            <p class="product-count">{copy.temporarilyUnavailable}</p>
          )}
        </div>
        {(signupHref || website || bskyHandle) && (
          <div class="product-actions">
            {signupHref && (
              <a
                class="gel product-action"
                href={signupHref}
                data-opening={direct ? "Opening…" : undefined}
                target={direct ? undefined : "_blank"}
                rel={direct ? "nofollow" : "noopener noreferrer"}
              >
                <span>
                  {!direct
                    ? "Sign-Up Page"
                    : inviteOnly
                    ? "Join with an Invite"
                    : "Create Account"}
                  {!direct && (
                    <>
                      {" "}
                      <span aria-hidden="true">↗</span>
                      <span class="sr-only">(opens in a new tab)</span>
                    </>
                  )}
                </span>
              </a>
            )}
            {website && (
              <a
                class="gel gel-silver product-website"
                href={website}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Visit Website (opens in a new tab)"
                title={linkHost(website)}
              >
                <WebsiteIcon />
                <span>Website</span>
              </a>
            )}
            {bskyHandle && (
              <a
                class="gel gel-silver product-bsky"
                href={`https://bsky.app/profile/${
                  encodeURIComponent(bskyHandle)
                }`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`@${bskyHandle} on Bluesky (opens in a new tab)`}
                title={`@${bskyHandle} on Bluesky`}
              >
                <BskyIcon />
              </a>
            )}
          </div>
        )}
      </header>

      <p class="product-about">{hostSummary(host)}</p>

      <h2 class="list-title">Good to Know</h2>
      <dl class="list">
        <Fact label="Joining" value={joining.label} note={joining.detail} />
        <Fact
          label="Data Location"
          value={location ?? "Not shared"}
          note={location
            ? "Where this host says account data is kept."
            : undefined}
        />
        {handleEndings.length > 0 && (
          <Fact
            label="Your Handle"
            value={handleEndings.join("\n")}
            note="Or use a domain you own."
          />
        )}
      </dl>

      {apps.length > 0 && (
        <section id="apps">
          <h2 class="list-title">
            {apps.length === 1 ? "App" : "Apps"} from This Host
          </h2>
          {apps.map((app) => (
            <div class="list host-app" key={app.slug}>
              <div class="cell">
                <span
                  class="app-icon host-mark"
                  style={{ "--s": "2.9rem" }}
                  data-initial={app.name.slice(0, 1)}
                  aria-hidden="true"
                >
                  <b>{app.name.slice(0, 1)}</b>
                  {app.iconUrl && (
                    <img
                      src={app.iconUrl}
                      alt=""
                      width="64"
                      height="64"
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                </span>
                <span class="cell-main">{app.name}</span>
                <a
                  class="gel gel-silver gel-sm"
                  href={app.site}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={linkHost(app.site)}
                >
                  <span>
                    Open App <span aria-hidden="true">↗</span>
                    <span class="sr-only">
                      : {app.name} (opens in a new tab)
                    </span>
                  </span>
                </a>
              </div>
              <a class="cell cell-out" href={app.url}>
                <span class="cell-main">
                  View in ATStore
                  <span class="sr-only">: {app.name}</span>
                  <small>Reviews, updates and more</small>
                </span>
              </a>
            </div>
          ))}
        </section>
      )}

      {links.length > 0 && (
        <>
          <h2 class="list-title">Links</h2>
          <ul class="list">
            {links.map(([label, href]) => (
              <li key={label}>
                <a class="cell cell-out" href={href} rel="noopener noreferrer">
                  <span class="cell-main">{label}</span>
                  <span class="cell-value link-host">
                    {linkHost(href)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}

      <HostOperator
        host={host}
        claim={claim}
        claimed={claimed}
        account={account}
        verifiedOwnerDid={verifiedOwnerDid}
      />

      <details class="list more">
        <summary class="cell">Technical Details</summary>
        <dl>
          <Fact label="Server" value={host.serviceEndpoint} />
          <Fact label="Server DID" value={pds?.did} />
          <Fact label="Profile DID" value={host.profileDid} />
          <Fact label="Host Record" value={host.serviceRecordUri} />
          <Fact
            label="Compatibility"
            value={hostHasCurrentConformance(host)
              ? `Passed, good until ${formatDate(host.conformanceExpiresAt!)}`
              : null}
          />
          <Fact
            label="Last Seen"
            value={host.lastObservedAt ? formatDate(host.lastObservedAt) : null}
          />
          <Fact
            label="Addresses"
            value={host.matchPatterns.length > 1
              ? host.matchPatterns.join("\n")
              : null}
          />
        </dl>
      </details>
    </div>
  );
}

/** Whoever runs the host sees what they can do next. Everyone else sees who
 * looks after it. */
function HostOperator(
  { host, claim, claimed, account, verifiedOwnerDid }: {
    host: AccountHost;
    claim: AccountHostClaim | null;
    claimed: boolean;
    account: ReturnType<typeof buildAccountMenuProps>;
    verifiedOwnerDid: string | null;
  },
) {
  const mine = Boolean(
    claim && account.user && verifiedOwnerDid === account.user.did,
  );
  const canClaim = hostClaimActionAvailable(host, claim);
  const canRecover = !mine && hostDnsRecoveryActionAvailable(
    claim,
    verifiedOwnerDid,
    account.user?.did ?? null,
  );
  const signIn = (label: string, body: string) =>
    account.user
      ? (
        <a class="cell cell-go" href={claimHostHref(host)}>
          <span class="cell-main">{label}</span>
        </a>
      )
      : (
        <ContextualSignInLink
          href={hostClaimSigninHref(host)}
          returnTo={claimHostHref(host)}
          action="host_claim"
          capabilities={HOST_MANAGEMENT_CAPABILITIES}
          targetName={host.displayName}
          title="Login"
          body={body}
          label={label}
          className="cell cell-go"
          rememberedAccounts={account.rememberedAccounts}
        />
      );
  return (
    <section>
      <h2 class="list-title">{mine ? "You Manage This Host" : "Operator"}</h2>
      <div class="list">
        {mine && (
          <a class="cell cell-go" href={manageHostHref(host)}>
            <span class="cell-main">Manage Host</span>
          </a>
        )}
        {!mine && claim && (
          <div class="cell">
            <span class="cell-main">Managed By</span>
            <span class="cell-value">
              {verifiedOwnerDid ? `@${claim.claimantHandle}` : "Checking…"}
            </span>
          </div>
        )}
        {!mine && claim && verifiedOwnerDid && (
          <a class="cell cell-go" href={manageHostHref(host)}>
            <span class="cell-main">
              Manage Host
              <small>Log in as @{claim.claimantHandle} to make changes.</small>
            </span>
          </a>
        )}
        {!mine && !claim && !canClaim && (
          <div class="cell">
            <span class="cell-main">Claimed</span>
            <span class="cell-value">Details unavailable right now</span>
          </div>
        )}
        {canRecover &&
          signIn(
            "Recover with DNS",
            `Login with the account that should manage ${host.displayName}, then prove you control the domain. The current manager stays in charge during a 48-hour review.`,
          )}
        {canClaim &&
          signIn(
            "Claim This Host",
            `Choose the account that will manage ${host.displayName}. You’ll prove that you run it in the next step.`,
          )}
      </div>
      <p class="list-note">
        {claimed && claim ? "Claim verified. " : ""}
        {canClaim
          ? "We gathered these details from public pages. If you run this host, claim it to correct them."
          : canRecover
          ? "Do you control this domain now? You can take over with a DNS record."
          : null}
      </p>
    </section>
  );
}

export function hostClaimActionAvailable(
  host: Pick<AccountHost, "verificationStatus">,
  claim: AccountHostClaim | null,
): boolean {
  return !claim && host.verificationStatus !== "claimed" &&
    host.verificationStatus !== "verified";
}

export function hostDnsRecoveryActionAvailable(
  claim: AccountHostClaim | null,
  verifiedOwnerDid: string | null,
  currentDid: string | null,
): boolean {
  return claim?.method === "pds_contact_email" && !!verifiedOwnerDid &&
    verifiedOwnerDid !== currentDid;
}

function Fact(
  { label, value, note }: {
    label: string;
    value: string | null | undefined;
    note?: string;
  },
) {
  if (!value) return null;
  return (
    <div class="cell">
      <dt class="cell-main">
        {label}
        {note && <small>{note}</small>}
      </dt>
      <dd class="cell-value">{value}</dd>
    </div>
  );
}

function linkHost(href: string): string {
  return new URL(href).hostname.replace(/^www\./, "");
}

function claimHostHref(host: AccountHost): string {
  return `/hosts/${encodeURIComponent(host.host)}/claim`;
}

function hostClaimSigninHref(host: AccountHost): string {
  return oauthSigninUrl({
    next: claimHostHref(host),
    action: "host_claim",
    capabilities: HOST_MANAGEMENT_CAPABILITIES,
    name: host.displayName,
  });
}

function manageHostHref(host: AccountHost): string {
  return `/hosts/${encodeURIComponent(host.host)}/manage`;
}

function hostSignupSummary(
  host: AccountHost,
  pds: PdsServerDescription | null,
): { label: string; detail: string } {
  const invite = pds?.inviteCodeRequired === true;
  const phone = pds?.phoneVerificationRequired === true;
  if (host.signupStatus !== "closed" && (invite || phone)) {
    return {
      label: invite && phone
        ? "Invite and phone number"
        : invite
        ? "Invite only"
        : "Phone number needed",
      detail: invite && phone
        ? "You’ll need an invite, and a phone number to confirm."
        : invite
        ? "You’ll need an invite to create an account here."
        : "You’ll confirm a phone number when you sign up.",
    };
  }
  const status = host.signupStatus === "unknown" &&
      pds?.inviteCodeRequired === false
    ? "open"
    : host.signupStatus;
  return {
    label: signupFriendlyLabel(status),
    detail: signupFriendlyDetail(status),
  };
}

function formatDate(ms: number): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })
    .format(ms);
}
