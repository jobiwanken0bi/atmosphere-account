import type { ComponentChildren } from "preact";
import { asset } from "fresh/runtime";
import { breakAtDots } from "../break-at-dots.tsx";
import type { LoginApp } from "../../lib/atmosphere-login.ts";
import { savedAccountPicture } from "../../lib/avatar.ts";
import { siteOrigin } from "../../lib/env.ts";
import { type SavedHost, savedHost } from "../../lib/login-host.ts";
import { appImageUrl, smallAvatarUrl } from "../../lib/media.ts";
import type { RememberedAccount } from "../../lib/remembered-accounts.ts";
import LoginPage, {
  AtmosphereMark,
  Chevron,
  Home,
  NO_SPELLCHECK,
  Outward,
  Picture,
  VERBATIM,
} from "./LoginPage.tsx";

/** What a login screen says about the app it's for. */
export interface LoginAppView {
  name: string;
  /** Where they'll be sent back to. An app picks its own name, not this. */
  site: string;
  logoUrl: string | null;
  status: LoginApp["status"];
}

export function loginAppView(app: LoginApp, returnUri: URL): LoginAppView {
  const known = app.status === "trusted" || app.status === "development";
  return {
    name: app.appName,
    site: returnUri.host,
    logoUrl: known ? smallPicture(app.logoUri) : null,
    status: app.status,
  };
}

/** What to call an app. Only a reviewed one gets to say. */
export function knownAs({ status, site, name }: LoginAppView): string {
  return status === "unverified" ? site : name;
}

function smallPicture(url: string | null): string | null {
  const image = appImageUrl(url, "icon");
  return image && new URL(smallAvatarUrl(image), siteOrigin()).href;
}

export interface PickerAccount extends RememberedAccount {
  /** Chooses this one. */
  href: string;
}

export interface PickerNotice {
  message: string;
  /** Something went wrong, rather than being called off. */
  bad?: boolean;
  /** It's about the handle they typed. */
  aboutHandle?: boolean;
}

export interface PickerView {
  app: LoginAppView;
  /** This request's own address. */
  path: string;
  cancelHref: string;
  accounts: PickerAccount[];
  notice?: PickerNotice | null;
  /** They asked to use another account, or need to type one again. */
  entryOpen?: boolean;
  handle?: string;
  editing?: boolean;
  /** This deployment can send people to their hosts. */
  available: boolean;
}

/** Who's asking. Until someone has looked at an app, it's known by its address,
 * which it can't make up. */
export function AppHeader(
  { app, title, hostPicture, children }: {
    app: LoginAppView;
    title: string;
    hostPicture?: string | null;
    children?: ComponentChildren;
  },
) {
  const unverified = app.status === "unverified";
  return (
    <>
      <header class="head journey">
        <Route app={app} hostPicture={hostPicture} />
        <h1>{title}</h1>
        {children ?? (
          <>
            <p class="to">
              to continue to <b {...VERBATIM}>{knownAs(app)}</b>
            </p>
            {!unverified && (
              <p class="site">
                {app.status === "trusted" && <Checked />}
                <span {...VERBATIM}>{app.site}</span>
                {app.status === "development" && <span>· In development</span>}
              </p>
            )}
          </>
        )}
      </header>
      {unverified && !children && (
        <p class="say warn">
          We haven’t reviewed this app. It calls itself{" "}
          <bdi>“{app.name}”</bdi>. Only continue if you trust{" "}
          <b {...VERBATIM}>{app.site}</b>.
        </p>
      )}
    </>
  );
}

/** Where this page is: between the app that sent them and the host that will
 * check it's them. The words around it say the same, so it's only to look at. */
function Route(
  { app, hostPicture }: { app: LoginAppView; hostPicture?: string | null },
) {
  return (
    <div class="route" aria-hidden="true">
      <Picture kind="icon" name={app.name} src={app.logoUrl} size={44} />
      <span class="hop" />
      <Here size={44} />
      <span class="hop" />
      <span class="icon" data-host-picture>
        <Home />
        {hostPicture && (
          <img
            src={asset(hostPicture)}
            alt=""
            width={44}
            height={44}
            data-spares=""
          />
        )}
      </span>
    </div>
  );
}

/** This page's own place in it: the logo on the sky, like the site's icon. */
function Here({ size }: { size: number }) {
  return (
    <span class="here" aria-hidden="true">
      <img
        src={asset("/assets/login-sky.webp")}
        alt=""
        width={size}
        height={size}
        data-spares=""
      />
      <AtmosphereMark />
    </span>
  );
}

function Checked() {
  return (
    <>
      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path
          fill-rule="evenodd"
          d="M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1Zm3.3 5.2a.75.75 0 0 0-1.1-1L7 8.6 5.8 7.4a.75.75 0 0 0-1.1 1l1.8 1.8c.3.3.8.3 1.1 0l3.7-4Z"
        />
      </svg>
      <span class="sr">Reviewed by Atmosphere:</span>
    </>
  );
}

export default function AccountPicker(view: PickerView) {
  const { app, accounts, cancelHref, notice } = view;
  const saved = accounts.length > 0;
  if (saved && view.editing) return <SavedAccounts {...view} />;
  const title = saved ? "Choose an Account" : "Enter Your Handle";
  return (
    <LoginPage
      title={title}
      cancelHref={cancelHref}
      picturesFrom={saved ? "https://cdn.bsky.app" : undefined}
    >
      <AppHeader app={app} title={title} hostPicture={onlyHost(accounts)} />
      {notice && !notice.aboutHandle && (
        <p
          class={notice.bad ? "say bad" : "say"}
          role={notice.bad ? "alert" : "status"}
        >
          {notice.message}
        </p>
      )}
      {saved
        ? (
          <>
            <div class="list" role="group" aria-label="Saved Accounts">
              {accounts.map((account) => (
                <AccountRow
                  key={account.did}
                  account={account}
                  appName={knownAs(app)}
                />
              ))}
              <details open={view.entryOpen}>
                <summary class="row">
                  <span class="face" aria-hidden="true">
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.75"
                      stroke-linecap="round"
                    >
                      <path d="M8 3v10M3 8h10" />
                    </svg>
                  </span>
                  <span class="who">
                    <strong>Use Another Account</strong>
                  </span>
                  <Chevron />
                </summary>
                <div class="entry">
                  <HandleForm {...view} labelled />
                </div>
              </details>
            </div>
            <p class="fine">
              <bdi {...VERBATIM}>{knownAs(app)}</bdi>{" "}
              only sees the one you choose.{" "}
              <a href={`${view.path}&edit=1`}>Edit Saved Accounts</a>
            </p>
          </>
        )
        : (
          <>
            <HandleForm {...view} />
            <p class="fine">
              This browser will remember your account. Next time any app sends
              you here, just choose it.
            </p>
          </>
        )}
      <HowItWorks app={app} />
    </LoginPage>
  );
}

/** The logo to show ahead of them, when every saved account is at one host. */
function onlyHost(accounts: RememberedAccount[]): string | null {
  const [first, ...others] = new Set(
    accounts.map(({ pdsUrl }) => savedHost(pdsUrl)?.picture ?? null),
  );
  return others.length ? null : first ?? null;
}

/** For anyone wondering whose page this is. It never leaves the login. */
function HowItWorks({ app }: { app: LoginAppView }) {
  return (
    <details class="how">
      <summary>
        How This Works
        <Chevron />
      </summary>
      <p>
        Login with Atmosphere isn’t another account. It sits between{" "}
        <bdi {...VERBATIM}>{knownAs(app)}</bdi>{" "}
        and your host, so you can choose an account instead of typing your
        handle in every app.
      </p>
      <ol>
        <li>
          <Here size={32} />
          <p>
            <strong>You choose an account here.</strong>{" "}
            Your list is saved in this browser. We never see your password.
          </p>
        </li>
        <li>
          <span class="icon" aria-hidden="true">
            <Home />
          </span>
          <p>
            <strong>Your host checks it’s you.</strong>{" "}
            Your account and password live there, at Bluesky for example. It
            asks before it lets an app in.
          </p>
        </li>
        <li>
          <Picture kind="icon" name={app.name} src={app.logoUrl} size={32} />
          <p>
            <strong>
              You’re back in <bdi {...VERBATIM}>{knownAs(app)}</bdi>.
            </strong>{" "}
            All we tell it is which account you chose.
          </p>
        </li>
      </ol>
      <a
        class="out"
        href={`${siteOrigin()}/#how-sign-in-works`}
        target="_blank"
        rel="noopener"
      >
        Watch How Login Works
        <span class="sr">(opens a video in a new tab)</span>
        <Outward />
      </a>
    </details>
  );
}

function AccountRow(
  { account, appName }: { account: PickerAccount; appName: string },
) {
  return (
    <a
      class="row"
      href={account.href}
      rel="nofollow"
      data-busy={`Returning to ${appName}…`}
    >
      <AccountName account={account} />
      <Chevron />
      <span class="wait" aria-hidden="true" />
    </a>
  );
}

function AccountName({ account }: { account: RememberedAccount }) {
  const host = savedHost(account.pdsUrl);
  return (
    <>
      <span class="pair">
        <Picture
          kind="face"
          name={account.handle}
          src={savedAccountPicture(account)}
          size={40}
        />
        {/* Its name is beside it, so there's nothing to add for a reader. */}
        {host?.picture && (
          <img
            class="badge"
            src={asset(host.picture)}
            alt=""
            width={18}
            height={18}
            decoding="async"
            data-spares=""
          />
        )}
      </span>
      <span class="who">
        <strong {...VERBATIM}>{breakAtDots(account.handle)}</strong>
        <span data-busy-label>{host?.name ?? "Saved in this browser"}</span>
      </span>
    </>
  );
}

function HandleForm(
  { path, handle, notice, available, labelled = false }: PickerView & {
    /** Nothing above it says what to type. */
    labelled?: boolean;
  },
) {
  if (!available) {
    return (
      <p class="say" role="status">
        Logging in isn’t available here right now. Try again shortly.
      </p>
    );
  }
  const wrong = notice?.aboutHandle ? notice.message : null;
  return (
    <>
      {/* The script sends this as a link. Without it, it's an ordinary form. */}
      <form class="ask" method="post" action="/oauth/login" data-handle-form>
        <input type="hidden" name="next" value={path} />
        <input type="hidden" name="continuation" value="login_selection" />
        <input type="hidden" name="choose" value="another" />
        <input type="hidden" name="capability" value="identity" />
        <label for="handle" class={labelled ? undefined : "sr"}>Handle</label>
        <div class="field">
          <AtmosphereMark />
          <input
            id="handle"
            name="handle"
            type="text"
            inputMode="email"
            autocomplete="off"
            autocapitalize="none"
            autocorrect="off"
            {...NO_SPELLCHECK}
            enterkeyhint="go"
            required
            maxLength={255}
            value={handle}
            placeholder="you.bsky.social"
            aria-invalid={wrong ? "true" : undefined}
            aria-describedby={wrong
              ? "handle-wrong handle-hint"
              : "handle-hint"}
          />
        </div>
        {wrong && <p class="wrong" id="handle-wrong" role="alert">{wrong}</p>}
        <button type="submit" class="main">
          <span>Continue</span>
          <span class="wait" aria-hidden="true" />
        </button>
        {/* The script says which host, once it knows. */}
        <p
          class="hint"
          id="handle-hint"
          aria-live="polite"
          aria-atomic="true"
        >
          Next, log in at{" "}
          <b data-host>your host</b>. We never see your password.
        </p>
      </form>
      <p class="after">
        New here? <a href={createAccountPath(path)}>Create an Account</a>
      </p>
    </>
  );
}

/** Making an account, then coming back to this same request with it. */
export function createAccountPath(path: string): string {
  return `/signin?${new URLSearchParams({
    mode: "create",
    next: path,
    continuation: "login_selection",
    capability: "identity",
  })}`;
}

/** Two places, kept apart: the list in this browser, which is all we have, and
 * the hosts, which have everything else. */
function SavedAccounts({ accounts, cancelHref, path }: PickerView) {
  const hosts = hostsOf(accounts);
  return (
    <LoginPage
      title="Saved Accounts"
      cancelHref={cancelHref}
      picturesFrom="https://cdn.bsky.app"
    >
      <header class="head">
        <h1>Saved Accounts</h1>
        <p class="to">
          They’re saved in this browser, ready for the next app that sends you
          here. Removing one doesn’t delete the account or log you out of
          anything.
        </p>
      </header>
      <ul class="list">
        {accounts.map((account) => (
          <li key={account.did}>
            <form class="row" method="post" action="/oauth/forget">
              <input type="hidden" name="did" value={account.did} />
              <input type="hidden" name="next" value={`${path}&edit=1`} />
              <AccountName account={account} />
              <button
                type="submit"
                class="small"
                aria-label={`Remove ${account.handle} from this browser`}
              >
                Remove
              </button>
            </form>
          </li>
        ))}
      </ul>
      {hosts.length > 0 && (
        <section>
          <h2>{hosts.length > 1 ? "At Your Hosts" : "At Your Host"}</h2>
          <p class="to">
            {hosts.length > 1
              ? "Your hosts look after your passwords and the apps you’ve let in."
              : "Your host looks after your password and the apps you’ve let in."}
          </p>
          <ul class="list">
            {hosts.map((host) => <HostLink key={host.accountPage} {...host} />)}
          </ul>
        </section>
      )}
      <a class="main" href={path}>Done</a>
    </LoginPage>
  );
}

type OpenHost = SavedHost & { accountPage: string };

/** Each host once, however many accounts are there. One we haven't checked has
 * nowhere to send them. */
function hostsOf(accounts: RememberedAccount[]): OpenHost[] {
  const hosts = new Map<string, OpenHost>();
  for (const { pdsUrl } of accounts) {
    const host = savedHost(pdsUrl);
    if (host?.accountPage) hosts.set(host.accountPage, host as OpenHost);
  }
  return [...hosts.values()];
}

/** Opens beside this login, which would otherwise be lost. */
function HostLink({ name, picture, accountPage }: OpenHost) {
  return (
    <li>
      <a
        class="row"
        href={accountPage}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Picture
          kind="logo"
          name={name}
          src={picture && asset(picture)}
          size={40}
        />
        <span class="who">
          <strong {...VERBATIM}>{name}</strong>
          <span>
            Manage at <b {...VERBATIM}>{new URL(accountPage).host}</b>
            <i class="sr">(opens in a new tab)</i>
          </span>
        </span>
        <Outward />
      </a>
    </li>
  );
}
