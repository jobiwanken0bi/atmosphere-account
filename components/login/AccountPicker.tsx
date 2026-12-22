import type { ComponentChildren } from "preact";
import { asset } from "fresh/runtime";
import { breakAtDots } from "../break-at-dots.tsx";
import type { LoginApp } from "../../lib/atmosphere-login.ts";
import { savedAccountPicture } from "../../lib/avatar.ts";
import { siteOrigin } from "../../lib/env.ts";
import { savedHost } from "../../lib/login-host.ts";
import { appImageUrl, smallAvatarUrl } from "../../lib/media.ts";
import type { RememberedAccount } from "../../lib/remembered-accounts.ts";
import LoginPage, {
  AtmosphereMark,
  Chevron,
  NO_SPELLCHECK,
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
  { app, title, children }: {
    app: LoginAppView;
    title: string;
    children?: ComponentChildren;
  },
) {
  const unverified = app.status === "unverified";
  return (
    <>
      <header class="head">
        <Picture kind="icon" name={app.name} src={app.logoUrl} size={56} />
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
  return (
    <LoginPage
      title={saved ? "Choose an Account" : "Log In"}
      cancelHref={cancelHref}
      picturesFrom={saved ? "https://cdn.bsky.app" : undefined}
    >
      <AppHeader
        app={app}
        title={saved ? "Choose an Account" : "Log In"}
      />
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
                  <HandleForm {...view} />
                </div>
              </details>
            </div>
            <p class="links">
              <a class="text" href={`${view.path}&edit=1`}>Manage Accounts</a>
            </p>
          </>
        )
        : <HandleForm {...view} />}
      <p class="fine">
        {saved
          ? (
            <>
              <bdi>{knownAs(app)}</bdi> will see which account you choose.
            </>
          )
          : "Your account will be saved in this browser for next time."}
      </p>
    </LoginPage>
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
  { path, handle, notice, available }: PickerView,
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
        <label for="handle">Handle</label>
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
        {/* The script says which host, once it knows. */}
        <p
          class="hint"
          id="handle-hint"
          aria-live="polite"
          aria-atomic="true"
        >
          <span>
            You’ll log in at <b data-host>your host</b>.
          </span>{" "}
          <span>We never see your password.</span>
        </p>
        <button type="submit" class="main">
          <span data-busy-label>Continue</span>
          <span class="wait" aria-hidden="true" />
        </button>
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

/** Each account's host is what lets apps in, so only it can put them out. It
 * opens beside this login, which would otherwise be lost. */
function ConnectedApps({ account }: { account: RememberedAccount }) {
  const host = savedHost(account.pdsUrl);
  if (!host?.accountPage) return null;
  return (
    <a
      class="apps"
      href={host.accountPage}
      target="_blank"
      rel="noopener noreferrer"
    >
      Manage Connected Apps
      <span class="sr">
        {` for ${account.handle} at ${host.name}, in a new tab`}
      </span>
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m5 11 6-6M6 5h5v5" />
      </svg>
    </a>
  );
}

/** Taking accounts off this browser. */
function SavedAccounts({ app, accounts, cancelHref, path }: PickerView) {
  return (
    <LoginPage
      title="Manage Accounts"
      cancelHref={cancelHref}
      picturesFrom="https://cdn.bsky.app"
    >
      <AppHeader app={app} title="Manage Accounts">
        <p class="to">
          Removing an account only takes it off this browser. Apps keep their
          access until you remove them at the account’s host.
        </p>
      </AppHeader>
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
            <ConnectedApps account={account} />
          </li>
        ))}
      </ul>
      <a class="main" href={path}>Done</a>
    </LoginPage>
  );
}
