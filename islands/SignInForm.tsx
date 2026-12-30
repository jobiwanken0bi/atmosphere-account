import { ATSTORE_URL } from "../lib/app-discovery.ts";
import type { ComponentChildren } from "preact";
import { createPortal } from "preact/compat";
import { WindowBar } from "../components/SkyFrame.tsx";
import {
  type HostHint,
  HostSymbol,
  SignInOpening,
  SignInReturn,
} from "../components/SignInHandoff.tsx";
import AtmosphereHandle from "../components/AtmosphereHandle.tsx";
import { breakAtDots } from "../components/break-at-dots.tsx";
import HostPicture from "../components/hosts/HostPicture.tsx";
import AccountEntryDisclosure from "../components/AccountEntryDisclosure.tsx";
import { useIslandT } from "../i18n/island.ts";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import type { CreateAccountHostOption } from "../lib/create-account-hosts.ts";
import { NO_HOST_DESCRIPTION } from "../lib/host-friendly.ts";
import { type HostSearchText, searchHosts } from "../lib/host-search.ts";
import type { OAuthCapability } from "../lib/oauth-scopes.ts";
import {
  isAccountCreationAction,
  isOAuthActionCapabilityRequest,
  type OAuthAction,
} from "../lib/oauth-action.ts";
import { isPlainLinkActivation } from "../lib/link-activation.ts";
import { makeRoomToType } from "../lib/room-to-type.ts";
import { useDialog } from "../lib/use-dialog.ts";
import { savedAccountPicture } from "../lib/avatar.ts";
import { WELCOME_PATH } from "../lib/welcome.ts";
import { RemoveSavedAccounts } from "../components/SavedAccounts.tsx";

export type SignInMode = "signin" | "create";

interface Props {
  /** Optional path to redirect to after successful login (defaults to
   *  `/account` for users and `/account/developer/apps` for projects). */
  returnTo?: string;
  /**
   * Account-type hint carried through OAuth. When `"project"` is set
   * (typically via a "Register an app" CTA), a freshly-signed-in
   * DID is auto-classified as a project account. Defaults to user.
   */
  intent?: "user" | "project";
  rememberedAccounts?: Array<
    {
      did: string;
      handle: string;
      pictureUrl?: string;
      accountHost?: HostHint | null;
    }
  >;
  /** Registered app shown by the picker, never inferred from the next URL. */
  returnAppName?: string;
  rich?: boolean;
  mode?: SignInMode;
  initialHandle?: string;
  /** Stable identifier used when a DID-owned action must stay on its owner.
   * Handles can change and remain display-only. */
  initialDid?: string;
  createAccountHosts?: CreateAccountHostOption[];
  createAccountHostsEndpoint?: string;
  createAccountError?: string | null;
  /** They changed their mind, which isn't an error. */
  createAccountCancelled?: boolean;
  createAccountHostsUnavailable?: boolean;
  createAccountStartUnavailable?: boolean;
  /** Product capabilities required by the action that opened this form. */
  capabilities?: readonly OAuthCapability[];
  /** Human-readable action context retained through OAuth error/retry paths. */
  action?: OAuthAction;
  targetName?: string;
  continuation?: "login_selection";
  chooseAnotherAccount?: boolean;
  manualAccountEntry?: boolean;
  allowAccountCreation?: boolean;
  /** The page has an Edit button for its saved accounts. */
  editable?: boolean;
  submitLabel?: string;
  forceReauthorization?: boolean;
  lockInitialHandle?: boolean;
  onAuthorizationStart?: () => void;
}
export type { CreateAccountHostOption } from "../lib/create-account-hosts.ts";

export default function SignInForm(
  {
    returnTo,
    intent,
    rememberedAccounts = [],
    returnAppName,
    rich = false,
    mode = "signin",
    initialHandle,
    initialDid,
    createAccountHosts = [],
    createAccountHostsEndpoint,
    createAccountError = null,
    createAccountCancelled = false,
    createAccountHostsUnavailable = false,
    createAccountStartUnavailable = false,
    capabilities = ["identity"],
    action,
    targetName,
    continuation,
    chooseAnotherAccount = false,
    manualAccountEntry = false,
    allowAccountCreation = true,
    editable = false,
    submitLabel,
    forceReauthorization = false,
    lockInitialHandle = false,
    onAuthorizationStart,
  }: Props,
) {
  const t = useIslandT();
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const handleId = `signin-handle-${id}`;
  const previewId = `signin-handle-preview-${id}`;
  const lockedHost = lockInitialHandle && initialDid
    ? rememberedAccounts.find((account) => account.did === initialDid)
      ?.accountHost
    : undefined;
  const hasRememberedAccounts = !lockInitialHandle &&
    rememberedAccounts.length > 0;
  const manualInitiallyVisible = !hasRememberedAccounts || !!initialHandle ||
    manualAccountEntry;
  const returnId = `signin-return-${id}`;
  const continueLabel = submitLabel ?? "Continue";
  const normalizedAction = action ?? "account";
  // Operators sign in with the account that will manage the host. Keep
  // existing explicit create links working for claims already in progress.
  const operatorLogin = normalizedAction === "host_claim" ||
    normalizedAction === "host_transfer";
  const canCreateAccount = allowAccountCreation &&
    isAccountCreationAction(normalizedAction) &&
    isOAuthActionCapabilityRequest(normalizedAction, capabilities);
  const loginSelectionContinuation = continuation ??
    (isLoginSelectionReturnTo(returnTo) ? "login_selection" : undefined);
  const here = {
    returnTo,
    intent,
    capabilities,
    action: normalizedAction,
    targetName,
    continuation: loginSelectionContinuation,
  };
  const loginHref = signinFallbackHref(here);
  const createAccountHref = canCreateAccount
    ? accountCreationFallbackHref(loginHref)
    : null;

  if (mode === "create") {
    return (
      <div class={`signin-flow signin-flow--rich signin-flow--create`}>
        {createAccountError && (
          <p
            class={createAccountCancelled ? "notice" : "notice notice-bad"}
            role={createAccountCancelled ? "status" : "alert"}
          >
            {createAccountError}
          </p>
        )}
        <p class="screen-intro">
          <span>
            Choose a host to store your account and keep it online.
          </span>{" "}
          <span>
            We’ll take you to its site to sign up, then bring you right back
            {loginSelectionContinuation && (
              <>
                {" "}to <bdi>{returnAppName ?? "the app"}</bdi>
              </>
            )}.
          </span>
        </p>
        <CreateAccountHostChooser
          initialHosts={createAccountHosts}
          initialError={createAccountHostsUnavailable}
          disabled={createAccountStartUnavailable}
          endpoint={createAccountHostsEndpoint}
          directoryLink={normalizedAction === "account" &&
            !loginSelectionContinuation &&
            (!returnTo || returnTo === WELCOME_PATH)}
          profileFrom={loginSelectionContinuation
            ? undefined
            : createAccountHref ?? undefined}
          returnTo={returnTo}
          intent={intent}
          capabilities={capabilities}
          action={action}
          targetName={targetName}
          continuation={loginSelectionContinuation}
          onAuthorizationStart={onAuthorizationStart}
        />
        <p class="list-note signin-create-note">
          Your account works with every{" "}
          <a href={ATSTORE_URL} rel="noreferrer">app</a>{" "}
          in the Atmosphere, and you can move it to another host later. You can
          even use your own domain as your handle, like{" "}
          <strong>you.com</strong>.
        </p>
      </div>
    );
  }

  return (
    <div
      class={`signin-flow ${rich ? "signin-flow--rich" : ""}`}
      data-remembered-count={String(
        hasRememberedAccounts ? rememberedAccounts.length : 0,
      )}
    >
      <section>
        {hasRememberedAccounts && (
          <div class="signin-subview signin-saved-view">
            <h2 class="list-title">Saved Accounts</h2>
            {editable && (
              <RemoveSavedAccounts
                accounts={rememberedAccounts.map((account) => ({
                  did: account.did,
                  handle: account.handle,
                  pictureUrl: pictureFor(account),
                  host: account.accountHost?.host,
                  hostName: account.accountHost?.displayName,
                }))}
                returnTo={`${
                  chooseAnotherAccount ? existingAccountHref(here) : loginHref
                }&edit=1`}
              />
            )}
            <div
              class="list saved-picking"
              role="group"
              aria-label="Saved Accounts"
            >
              {rememberedAccounts.map((account, index) => (
                <form
                  key={account.did}
                  method="POST"
                  action="/oauth/login"
                  class="signin-account-switch-form"
                  onSubmit={onAuthorizationStart}
                  data-submit-once="true"
                >
                  <input type="hidden" name="handle" value={account.did} />
                  {returnTo && (
                    <input type="hidden" name="next" value={returnTo} />
                  )}
                  {intent && (
                    <input type="hidden" name="intent" value={intent} />
                  )}
                  {action && (
                    <input type="hidden" name="action" value={action} />
                  )}
                  {chooseAnotherAccount && (
                    <input type="hidden" name="choose" value="another" />
                  )}
                  {loginSelectionContinuation && (
                    <input
                      type="hidden"
                      name="continuation"
                      value={loginSelectionContinuation}
                    />
                  )}
                  {targetName && (
                    <input type="hidden" name="name" value={targetName} />
                  )}
                  {capabilities.map((capability) => (
                    <input
                      type="hidden"
                      name="capability"
                      value={capability}
                    />
                  ))}
                  <button
                    type="submit"
                    class="cell cell-go signin-account-row"
                    data-pending-label="Opening…"
                    data-dialog-initial-focus={index === 0 &&
                        !manualInitiallyVisible
                      ? "true"
                      : undefined}
                  >
                    <span
                      class="signin-account-avatar"
                      data-initial={account.handle.slice(0, 1)}
                      aria-hidden="true"
                    >
                      <span class="signin-account-avatar-fallback">
                        {account.handle.slice(0, 1).toUpperCase()}
                      </span>
                      <img
                        src={pictureFor(account)}
                        alt=""
                        width="42"
                        height="42"
                        loading="lazy"
                        decoding="async"
                        onError={(event) => {
                          event.currentTarget.remove();
                        }}
                      />
                    </span>
                    <span class="signin-account-copy">
                      <strong>
                        <AtmosphereHandle handle={account.handle} wraps />
                      </strong>
                      <span data-account-host={account.accountHost?.host}>
                        {account.accountHost && <HostSymbol />}
                        {account.accountHost
                          ? `Hosted by ${account.accountHost.displayName}`
                          : "Saved on this device"}
                      </span>
                    </span>
                    <span
                      class="signin-account-status"
                      aria-live="polite"
                      data-submit-once-label
                    >
                      Continue
                    </span>
                  </button>
                </form>
              ))}
            </div>
            {forceReauthorization && (
              <SignInReturn approval appName={returnAppName} />
            )}
          </div>
        )}

        <ManualAccountEntry
          open={manualInitiallyVisible}
          disclosure={hasRememberedAccounts}
        >
          <form
            method="POST"
            action="/oauth/login"
            class="signin-form"
            onSubmit={onAuthorizationStart}
            data-account-host={lockedHost?.host}
            data-signin-preview={lockInitialHandle ? undefined : "true"}
            data-preview-loading={t.signin.previewLoading}
            data-preview-not-found={t.signin.previewNotFound}
            data-submit-label={continueLabel}
            data-submitting-label="Opening sign-in…"
            data-error-label="Login with Atmosphere could not be started. Check the handle or try again shortly."
          >
            {lockInitialHandle && initialDid && (
              <input type="hidden" name="handle" value={initialDid} />
            )}
            {returnTo && <input type="hidden" name="next" value={returnTo} />}
            {loginSelectionContinuation && (
              <input
                type="hidden"
                name="continuation"
                value={loginSelectionContinuation}
              />
            )}
            {chooseAnotherAccount && (
              <input type="hidden" name="choose" value="another" />
            )}
            {intent && <input type="hidden" name="intent" value={intent} />}
            {action && <input type="hidden" name="action" value={action} />}
            {targetName && (
              <input type="hidden" name="name" value={targetName} />
            )}
            {capabilities.map((capability) => (
              <input type="hidden" name="capability" value={capability} />
            ))}
            <SignInReturn
              id={returnId}
              host={lockedHost}
              appName={returnAppName}
              approval={forceReauthorization || lockInitialHandle}
            />
            <div class="signin-form-preview-wrap">
              <label class="sr-only" for={handleId}>
                {rich ? "Atmosphere Handle" : t.signin.signInLabel}
              </label>
              <div class="signin-form-row">
                <div class="signin-handle-field">
                  <span class="signin-handle-prefix" aria-hidden="true">
                    <img src="/union.svg" alt="" width="20" height="20" />
                  </span>
                  <input
                    id={handleId}
                    name={lockInitialHandle && initialDid
                      ? undefined
                      : "handle"}
                    type="text"
                    aria-describedby={returnId}
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellcheck={false}
                    autoComplete="off"
                    required
                    value={initialHandle ?? ""}
                    readOnly={lockInitialHandle}
                    placeholder={loginSelectionContinuation
                      ? "Handle"
                      : t.signin.handlePlaceholder}
                    class="signin-form-input"
                    data-signin-preview-id={lockInitialHandle
                      ? undefined
                      : previewId}
                    data-signin-preview-input={lockInitialHandle
                      ? undefined
                      : "true"}
                    data-dialog-initial-focus={manualInitiallyVisible
                      ? "true"
                      : undefined}
                  />
                  <div
                    class="signin-selected"
                    data-signin-selected="true"
                    hidden
                  />
                </div>
                <button type="submit" class="signin-form-submit">
                  {continueLabel}
                </button>
                <SignInOpening host={lockedHost} />
              </div>
            </div>
          </form>

          {createAccountHref && !operatorLogin && (
            <a
              class="signin-create-account-link"
              href={createAccountHref}
              onClick={(event) => {
                if (isPlainLinkActivation(event)) onAuthorizationStart?.();
              }}
            >
              Create an Atmosphere Account
            </a>
          )}
        </ManualAccountEntry>
      </section>
    </div>
  );
}

function ManualAccountEntry(
  { children, open, disclosure }: {
    children: ComponentChildren;
    open: boolean;
    disclosure: boolean;
  },
) {
  return disclosure
    ? <AccountEntryDisclosure open={open}>{children}</AccountEntryDisclosure>
    : <div class="signin-manual-view">{children}</div>;
}

function isLoginSelectionReturnTo(returnTo?: string): boolean {
  if (!returnTo) return false;
  try {
    return new URL(returnTo, "https://local.invalid").pathname ===
      "/login/select";
  } catch {
    return false;
  }
}

type SignupFilter = "all" | "open" | "invite_required";
interface ListState {
  query: string;
  signupFilter: SignupFilter;
  shown: number;
  scroll: number;
}
const FIRST_HOSTS = 12;
const MORE_HOSTS = 24;

function CreateAccountHostChooser(
  {
    initialHosts,
    initialError,
    disabled,
    endpoint,
    directoryLink,
    profileFrom,
    returnTo,
    intent,
    capabilities,
    action,
    targetName,
    continuation,
    onAuthorizationStart,
  }: {
    initialHosts: CreateAccountHostOption[];
    initialError?: boolean;
    disabled?: boolean;
    endpoint?: string;
    /** Only when leaving this page wouldn't lose what they came to do. */
    directoryLink?: boolean;
    /** This page, so a host's page can send people back to it and sign them up
     * for the same thing. Without it, host pages open in a new tab. */
    profileFrom?: string;
    returnTo?: string;
    intent?: "user" | "project";
    capabilities: readonly OAuthCapability[];
    action?: OAuthAction;
    targetName?: string;
    continuation?: "login_selection";
    onAuthorizationStart?: () => void;
  },
) {
  const [query, setQuery] = useState("");
  const [signupFilter, setSignupFilter] = useState<SignupFilter>("all");
  const [allHosts, setAllHosts] = useState(initialHosts);
  const [shown, setShown] = useState(FIRST_HOSTS);
  const [preview, setPreview] = useState<
    {
      host: CreateAccountHostOption;
      href: string;
    } | null
  >(null);
  const { accountHostChooser: t, hostsDirectory: directory } = useIslandT();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(!!initialError);
  const chooser = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const filterName = useId();

  useEffect(() => {
    makeRoomToType(searchInput.current!, chooser.current!, ".signin-host-list");
  }, []);

  // Coming back from a host's page finds the list as it was left.
  useLayoutEffect(() => {
    const left = history.state?.hostList as ListState | undefined;
    if (!left) return;
    setQuery(left.query);
    setSignupFilter(left.signupFilter);
    setShown(left.shown);
    requestAnimationFrame(() =>
      scrollTo({ top: left.scroll, behavior: "instant" })
    );
  }, []);
  function rememberList() {
    const hostList: ListState = {
      query,
      signupFilter,
      shown,
      scroll: Math.round(scrollY),
    };
    history.replaceState({ ...history.state, hostList }, "");
  }

  const { hosts, close } = useMemo(() =>
    searchHosts(
      // A cached response from an older appview can include external-only links.
      allHosts.filter((host) =>
        host.oauthAccountCreation === true &&
        (signupFilter === "all" || host.signupStatus === signupFilter)
      ),
      query,
      createAccountSearchText,
    ), [allHosts, signupFilter, query]);
  const left = hosts.length - shown;

  async function loadHosts() {
    if (!endpoint || loading) return;
    setLoading(true);
    try {
      const response = await fetch(endpoint, {
        headers: { accept: "application/json" },
      });
      if (!response.ok) throw new Error(`Hosts HTTP ${response.status}`);
      const payload = await response.json() as {
        hosts?: CreateAccountHostOption[];
      };
      setAllHosts(Array.isArray(payload.hosts) ? payload.hosts : []);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  function showMore() {
    // The button goes once everything is out, so keep the keyboard in the list.
    if (left <= MORE_HOSTS) {
      const last = list.current?.querySelectorAll<HTMLElement>(
        ".signin-host-info-button",
      );
      last?.[last.length - 1]?.focus({ preventScroll: true });
    }
    setShown(shown + MORE_HOSTS);
  }

  return (
    <div class="signin-host-chooser" ref={chooser}>
      <label class="search">
        <span class="sr-only">Search account hosts</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="10" cy="10" r="6.75" />
          <path d="m15.2 15.2 5.3 5.3" />
        </svg>
        <input
          type="search"
          value={query}
          onInput={(event) => {
            setQuery(event.currentTarget.value);
            setShown(FIRST_HOSTS);
          }}
          onKeyDown={(event) => {
            // Put a phone's keyboard away, so the results are in view.
            if (event.key === "Enter" && !event.isComposing) {
              event.currentTarget.blur();
            }
          }}
          ref={searchInput}
          placeholder={t.query}
          autocomplete="off"
          autocapitalize="none"
          enterkeyhint="search"
          spellcheck={false}
        />
      </label>
      <div class="segments" role="radiogroup" aria-label={t.filter}>
        {([
          ["all", directory.signupAll],
          ["open", directory.signupOpen],
          ["invite_required", directory.signupInvite],
        ] as const).map(([value, label]) => (
          <label key={value}>
            <input
              type="radio"
              class="sr-only"
              name={filterName}
              value={value}
              checked={signupFilter === value}
              onChange={() => {
                setSignupFilter(value);
                setShown(FIRST_HOSTS);
              }}
            />
            {value !== "all" && (
              <span class="light" data-signup={value} aria-hidden="true" />
            )}
            {label}
          </label>
        ))}
      </div>
      <div class="signin-host-results">
        <span class="signin-host-results-status" aria-live="polite">
          {loading
            ? "Loading hosts…"
            : error
            ? "The host list is temporarily unavailable."
            : close
            ? directory.closeMatches(hosts.length, query.trim())
            : t.directCount(hosts.length)}
        </span>
        {directoryLink && <a href="/hosts">{t.viewAll}</a>}
      </div>
      {error && endpoint && (
        <button
          type="button"
          class="gel gel-silver signin-host-retry"
          disabled={loading}
          onClick={loadHosts}
        >
          {directory.retry}
        </button>
      )}
      {(!error || hosts.length > 0) && (
        <div
          class="list signin-host-list"
          aria-busy={loading ? "true" : "false"}
          ref={list}
          onClickCapture={rememberList}
        >
          {!loading && !error && hosts.length === 0 && (
            <div class="signin-host-empty">
              {query.trim() || signupFilter !== "all"
                ? (
                  <>
                    <p>{t.empty}</p>
                    <button
                      class="gel gel-silver"
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setSignupFilter("all");
                        searchInput.current?.focus();
                      }}
                    >
                      {t.reset}
                    </button>
                  </>
                )
                : (
                  <>
                    <p>{t.noOptions}</p>
                    {endpoint && (
                      <button
                        class="gel gel-silver"
                        type="button"
                        onClick={loadHosts}
                      >
                        {directory.retry}
                      </button>
                    )}
                  </>
                )}
            </div>
          )}
          {hosts.slice(0, shown).map((host, index) => {
            const href = createAccountHostHref(
              host,
              returnTo,
              intent,
              capabilities,
              action,
              targetName,
              continuation,
            );
            const label = [
              t.signupWith(host.name),
              host.recommendationLabel,
              host.signupStatus === "invite_required"
                ? directory.signupInvite
                : directory.signupOpen,
            ].filter(Boolean).join(", ");
            return (
              <div
                key={host.host}
                class={`signin-host-option${disabled ? " is-disabled" : ""}${
                  host.recommended ? " is-recommended" : ""
                }`}
              >
                {disabled
                  ? (
                    <div
                      class="signin-host-row"
                      role="link"
                      aria-disabled="true"
                      aria-label={label}
                      aria-describedby={aboutHostId(host)}
                    >
                      <CreateAccountHostRow host={host} lazy={index > 7} />
                    </div>
                  )
                  : (
                    <a
                      class="signin-host-row"
                      href={href}
                      aria-label={label}
                      aria-describedby={aboutHostId(host)}
                      data-opening={`Opening ${host.name}…`}
                      rel="nofollow"
                      onClick={(event) => {
                        if (!isPlainLinkActivation(event)) return;
                        onAuthorizationStart?.();
                      }}
                    >
                      <CreateAccountHostRow host={host} lazy={index > 7} />
                    </a>
                  )}
                <a
                  class="signin-host-info-button"
                  href={`/hosts/${encodeURIComponent(host.host)}${
                    profileFrom
                      ? `?${new URLSearchParams({ from: profileFrom })}`
                      : ""
                  }`}
                  target={profileFrom ? undefined : "_blank"}
                  rel={profileFrom ? undefined : "noopener noreferrer"}
                  aria-label={t.aboutHost(host.name)}
                  aria-haspopup="dialog"
                  title={t.aboutHost(host.name)}
                  onClick={(event) => {
                    if (!isPlainLinkActivation(event)) return;
                    event.preventDefault();
                    setPreview({ host, href: event.currentTarget.href });
                  }}
                />
              </div>
            );
          })}
        </div>
      )}
      {left > 0 && (
        <button type="button" class="gel gel-silver" onClick={showMore}>
          {directory.showMore(Math.min(left, MORE_HOSTS))}
        </button>
      )}
      {preview && (
        <HostPreview
          {...preview}
          newTab={!profileFrom}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}

function createAccountSearchText(
  host: CreateAccountHostOption,
): HostSearchText {
  return {
    name: host.name,
    domains: [host.host],
    endings: host.handleEndings,
    description: host.description,
    places: [host.location],
    inviteOnly: host.signupStatus === "invite_required",
  };
}

function SignupHostPicture(
  { host, lazy = false }: { host: CreateAccountHostOption; lazy?: boolean },
) {
  return (
    <HostPicture
      host={host.host}
      kind={host.kind}
      pictures={[host.avatarUrl, ...(host.spareAvatarUrls ?? [])].filter((
        url,
      ): url is string => !!url)}
      lazy={lazy}
      small
    />
  );
}

function SignupHostFacts(
  { host, location }: {
    host: CreateAccountHostOption;
    location?: string | null;
  },
) {
  const t = useIslandT().hostsDirectory;
  const status = host.signupStatus === "invite_required"
    ? t.signupInvite
    : t.signupOpen;
  return (
    <span class="signin-host-meta">
      <span class="light" title={status} data-signup={host.signupStatus}>
        {status}
      </span>
      {location && <span class="pin">{location}</span>}
    </span>
  );
}

/** Where a host's row says what it is, if it does. */
function aboutHostId(host: CreateAccountHostOption): string | undefined {
  return host.description === NO_HOST_DESCRIPTION
    ? undefined
    : `about-${host.host}`;
}

function CreateAccountHostRow(
  { host, lazy }: { host: CreateAccountHostOption; lazy: boolean },
) {
  const aboutId = aboutHostId(host);
  return (
    <>
      <SignupHostPicture host={host} lazy={lazy} />
      <span class="signin-host-title">
        <strong data-opening-slot>
          <span class="signin-host-name">
            {host.name === host.host
              ? breakAtDots(host.name)
              : host.name.split(/(?<=[a-z])(?=[A-Z])/).map((part, i) => (
                <>{i > 0 && <wbr />}{part}</>
              ))}
          </span>
        </strong>
        {host.recommendationLabel
          ? (
            <span class="signin-host-recommendation">
              {host.recommendationLabel}
            </span>
          )
          : host.name !== host.host && (
            <span class="signin-host-domain">{breakAtDots(host.host)}</span>
          )}
      </span>
      {aboutId && (
        <span class="signin-host-about" id={aboutId}>{host.description}</span>
      )}
      <SignupHostFacts host={host} />
      <span class="signin-host-arrow" aria-hidden="true" />
    </>
  );
}

/** Keep the list and its scroll position while comparing hosts. The info
 * link still leads to the profile before hydration and on modified clicks. */
function HostPreview({ host, href, newTab, onClose }: {
  host: CreateAccountHostOption;
  href: string;
  newTab: boolean;
  onClose: () => void;
}) {
  const t = useIslandT().accountHostChooser;
  const title = useId();
  const bio = useId();
  const dialog = useDialog(true, onClose);
  return createPortal(
    <div
      class="modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        class="screen signin-host-preview"
        role="dialog"
        aria-modal="true"
        aria-labelledby={title}
        aria-describedby={bio}
        ref={dialog}
        tabIndex={-1}
      >
        <WindowBar
          navigation={
            <button type="button" class="gel gel-red gel-sm" onClick={onClose}>
              {t.close}
            </button>
          }
        />
        <div class="screen-body">
          <div class="signin-host-preview-title">
            <SignupHostPicture host={host} />
            <div>
              <h2 id={title}>{host.name}</h2>
              {host.name !== host.host && <p>{breakAtDots(host.host)}</p>}
            </div>
          </div>
          <p id={bio}>{host.description}</p>
          <SignupHostFacts host={host} location={host.location} />
          <a
            class="gel gel-block"
            href={href}
            target={newTab ? "_blank" : undefined}
            rel={newTab ? "noopener noreferrer" : undefined}
          >
            {t.fullProfile}
            {newTab && (
              <>
                <span aria-hidden="true">↗</span>
                <span class="sr-only">{t.newTab}</span>
              </>
            )}
          </a>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function createAccountHostHref(
  host: CreateAccountHostOption,
  returnTo?: string,
  intent?: "user" | "project",
  capabilities: readonly OAuthCapability[] = ["identity"],
  action?: OAuthAction,
  targetName?: string,
  continuation?: "login_selection",
): string {
  if (!host.oauthAccountCreation) return host.href;
  const normalizedAction = action ?? "account";
  if (!isAccountCreationAction(normalizedAction)) {
    throw new TypeError(
      `Account creation is not available for OAuth action "${normalizedAction}"`,
    );
  }
  if (!isOAuthActionCapabilityRequest(normalizedAction, capabilities)) {
    throw new TypeError(
      `Invalid capability bundle for OAuth action "${normalizedAction}"`,
    );
  }
  const params = new URLSearchParams({ host: host.host });
  if (returnTo) params.set("next", returnTo);
  if (intent) params.set("intent", intent);
  for (const capability of capabilities) {
    params.append("capability", capability);
  }
  params.set("action", normalizedAction);
  if (targetName?.trim()) params.set("name", targetName.trim().slice(0, 120));
  if (continuation) params.set("continuation", continuation);
  return `/oauth/create?${params.toString()}`;
}

function pictureFor(account: { did: string; pictureUrl?: string }): string {
  return account.pictureUrl ?? savedAccountPicture(account);
}

/** Where "I already have an account" goes from the create screen. */
export function existingAccountHref(
  input: Omit<
    Parameters<typeof signinFallbackHref>[0],
    "chooseAnotherAccount" | "manualAccountEntry"
  >,
): string {
  return signinFallbackHref({
    ...input,
    continuation: input.continuation ??
      (isLoginSelectionReturnTo(input.returnTo)
        ? "login_selection"
        : undefined),
    chooseAnotherAccount: true,
  });
}

export function accountCreationFallbackHref(fallbackHref: string): string {
  if (!isSafeSigninFallback(fallbackHref)) return "/signin?mode=create";
  const url = new URL(fallbackHref, "https://atmosphere.invalid");
  if (url.pathname !== "/signin") return "/signin?mode=create";
  url.searchParams.set("mode", "create");
  return `${url.pathname}?${url.searchParams.toString()}${url.hash}`;
}

export function signinFallbackHref(
  {
    returnTo,
    intent,
    capabilities = ["identity"],
    action,
    targetName,
    continuation,
    chooseAnotherAccount = false,
    manualAccountEntry = false,
  }: {
    returnTo?: string;
    intent?: "user" | "project";
    capabilities?: readonly OAuthCapability[];
    action?: OAuthAction;
    targetName?: string;
    continuation?: "login_selection";
    chooseAnotherAccount?: boolean;
    manualAccountEntry?: boolean;
  },
): string {
  const params = new URLSearchParams();
  if (returnTo) params.set("next", returnTo);
  if (intent) params.set("intent", intent);
  if (action) params.set("action", action);
  if (targetName?.trim()) params.set("name", targetName.trim().slice(0, 120));
  if (continuation) params.set("continuation", continuation);
  for (const capability of capabilities) {
    params.append("capability", capability);
  }
  if (chooseAnotherAccount) params.set("choose", "another");
  if (manualAccountEntry) params.set("entry", "manual");
  const query = params.toString();
  return `/signin${query ? `?${query}` : ""}`;
}

function isSafeSigninFallback(value: string): boolean {
  if (
    !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")
  ) return false;
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127) return false;
  }
  return true;
}
