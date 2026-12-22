import { define } from "../utils.ts";
import { normalizeSignInHandleHint } from "../lib/signin-handle.ts";
import { WELCOME_PATH } from "../lib/welcome.ts";
import Nav from "../components/Nav.tsx";
import { EditSavedAccounts } from "../components/SavedAccounts.tsx";
import Sky from "../components/Sky.tsx";
import { WindowBack, WindowBar } from "../components/SkyFrame.tsx";
import Footer from "../components/Footer.tsx";
import SignInForm, {
  createAccountHostHref,
  type CreateAccountHostOption,
  existingAccountHref,
} from "../islands/SignInForm.tsx";
import {
  createAccountPath,
  loginAppView,
} from "../components/login/AccountPicker.tsx";
import HostChooser from "../components/login/HostChooser.tsx";
import { renderLoginPage } from "../components/login/LoginPage.tsx";
import { pickerCancelHref } from "./login/select.tsx";
import { buildAccountMenuProps } from "../lib/account-menu-props.ts";
import { getAppUser } from "../lib/account-types.ts";
import { listCreateAccountHostOptions } from "../lib/create-account-hosts.ts";
import {
  type LoginApp,
  loginRequestToPath,
  readLoginRequest,
  resolveLoginAppForRequest,
} from "../lib/atmosphere-login.ts";
import { getSessionForCapabilities, isOAuthConfigured } from "../lib/oauth.ts";
import { refreshRememberedAccountCookies } from "../lib/remembered-accounts.ts";
import {
  normalizeOAuthCapabilities,
  type OAuthCapability,
} from "../lib/oauth-scopes.ts";
import { knownAccountHostForPicker } from "../lib/account-hosts.ts";
import { type HostHint, SignInReturn } from "../components/SignInHandoff.tsx";
import AtmosphereHandle from "../components/AtmosphereHandle.tsx";
import {
  type AccountCreationError,
  accountCreationErrorMessage,
  isAccountCreationError,
  isActiveOAuthActionCapabilityRequest,
  isOAuthAction,
  type OAuthAction,
  safeOAuthTargetName,
} from "../lib/oauth-action.ts";
import {
  authActionCopy,
  oauthActionAllowsAccountCreation,
} from "../lib/oauth-action-copy.ts";
import { oauthAuthorizationExitHref } from "../lib/oauth-cancellation.ts";
import { hasValidLoginSelectionContinuationBinding } from "../lib/oauth-continuation.ts";
import { devPickerAccountForDid } from "../lib/dev-picker-demo.ts";
import { IS_DEV } from "../lib/env.ts";
import { appDetailBackNavigation } from "../lib/host-directory-navigation.ts";
import { isSafeRelativePath } from "../lib/security.ts";
import {
  InvalidOAuthRequestInputError,
  optionalEnum,
  optionalSafeRelativePath,
  repeatedSearchValues,
  singleSearchValue,
} from "../lib/oauth-request-input.ts";

export { authActionCopy } from "../lib/oauth-action-copy.ts";

const MAX_SIGNIN_QUERY_BYTES = 16_384;

export const handler = define.handlers({
  async GET(ctx) {
    let request;
    try {
      request = readSignInAuthorizationRequest(ctx.url);
    } catch {
      return new Response(
        "This sign-in link is invalid. Return to the previous page and try again.",
        { status: 400, headers: { "cache-control": "no-store" } },
      );
    }
    const pickerRedirect = loginSelectionSignInRedirect(request);
    if (pickerRedirect) {
      return new Response(null, {
        status: 303,
        headers: { location: pickerRedirect, "cache-control": "no-store" },
      });
    }
    const {
      next,
      initialHandle,
      intent,
      requestedMode: mode,
      choosingAnotherAccount,
      manualAccountEntry,
      continuation,
      capabilities,
      action,
      targetName,
      permissionState,
      createError,
    } = request;
    const allowAccountCreation = oauthActionAllowsAccountCreation(action);
    if (mode === "create" && !allowAccountCreation) {
      return new Response(
        "This account-creation link is invalid. Return to the previous page and try again.",
        { status: 400, headers: { "cache-control": "no-store" } },
      );
    }
    if (
      ctx.state.user && shouldUseExistingAccount(
        mode,
        choosingAnotherAccount,
      )
    ) {
      // Validate and refresh the token before auto-continuing. Trusting only
      // the stored scope can bounce a revoked/expired session endlessly
      // between this route and the protected destination.
      const oauthSession = await getSessionForCapabilities(
        ctx.state.user.did,
        capabilities,
        { quiet: true },
      );
      if (
        oauthSession &&
        permissionState !== "partial" && permissionState !== "concurrent" &&
        permissionState !== "denied" && permissionState !== "required" &&
        permissionState !== "failed"
      ) {
        return new Response(null, {
          status: 303,
          headers: { location: next ?? "/account" },
        });
      }
    }
    const account = buildAccountMenuProps(ctx.state);
    const cachedIdentity = account.user
      ? await getAppUser(account.user.did).catch(() => null)
      : null;
    const devIdentity = account.user && IS_DEV
      ? devPickerAccountForDid(account.user.did)
      : null;
    const currentAccountIdentity = account.user
      ? {
        displayName: cachedIdentity?.displayName ??
          devIdentity?.displayName ?? null,
        avatarUrl: `/api/registry/avatar/${
          encodeURIComponent(account.user.did)
        }`,
      }
      : null;
    if (mode === "create" && continuation === "login_selection" && next) {
      return await renderCreateAccountForApp(next, createError);
    }
    const createAccountApp = mode === "create"
      ? await createAccountAppForNext(next)
      : null;
    const createAccountHosts = mode === "create"
      ? await loadCreateAccountHosts(createAccountApp)
      : { hosts: [], unavailable: false };
    const createAccountHostsEndpoint = createAccountHostsEndpointForNext(
      next,
      createAccountApp,
    );
    const createAccountError = createError
      ? accountCreationErrorMessage(createError)
      : null;
    const response = await ctx.render(
      (
        <SignInPageContent
          account={account}
          currentAccountIdentity={currentAccountIdentity}
          mode={mode}
          next={next ?? (mode === "create" ? WELCOME_PATH : "/account")}
          intent={intent}
          capabilities={capabilities}
          action={action}
          targetName={targetName}
          permissionState={permissionState}
          choosingAnotherAccount={choosingAnotherAccount}
          manualAccountEntry={manualAccountEntry}
          continuation={continuation ?? undefined}
          allowAccountCreation={allowAccountCreation}
          initialHandle={initialHandle}
          editing={ctx.url.searchParams.get("edit") === "1"}
          returnAppName={createAccountApp?.appName}
          createAccountHosts={createAccountHosts.hosts}
          createAccountHostsUnavailable={createAccountHosts.unavailable}
          createAccountHostsEndpoint={createAccountHostsEndpoint}
          createAccountError={createAccountError}
          createAccountCancelled={createError === "authorization_cancelled"}
          oauthConfigured={isOAuthConfigured()}
        />
      ),
      { headers: { "cache-control": "no-store" } },
    );
    // Refresh from the signed records. Menu props only carry display hints.
    if (ctx.state.rememberedAccounts.length > 0) {
      const cookies = await refreshRememberedAccountCookies(
        ctx.state.rememberedAccounts,
      );
      for (const cookie of cookies) {
        response.headers.append("set-cookie", cookie);
      }
    }
    return response;
  },
});

export function readSignInAuthorizationRequest(url: URL) {
  if (url.search.length > MAX_SIGNIN_QUERY_BYTES) {
    throw new InvalidOAuthRequestInputError();
  }
  const next = optionalSafeRelativePath(
    singleSearchValue(url.searchParams, "next"),
  );
  const rawHandle = singleSearchValue(url.searchParams, "handle");
  const initialHandle = rawHandle === null
    ? undefined
    : normalizeSignInHandleHint(rawHandle);
  if (rawHandle !== null && !initialHandle) {
    throw new InvalidOAuthRequestInputError();
  }
  const intent = optionalEnum(
    singleSearchValue(url.searchParams, "intent"),
    ["project", "user"] as const,
  ) ?? undefined;
  const mode = optionalEnum(
    singleSearchValue(url.searchParams, "mode"),
    ["signin", "create"] as const,
  );
  const choose = optionalEnum(
    singleSearchValue(url.searchParams, "choose"),
    ["another"] as const,
  );
  const entry = optionalEnum(
    singleSearchValue(url.searchParams, "entry"),
    ["manual"] as const,
  );
  const continuation = optionalEnum(
    singleSearchValue(url.searchParams, "continuation"),
    ["login_selection"] as const,
  );
  const capabilities = normalizeOAuthCapabilities(
    repeatedSearchValues(url.searchParams, "capability"),
  );
  if (!capabilities) throw new InvalidOAuthRequestInputError();
  const rawAction = singleSearchValue(url.searchParams, "action");
  if (rawAction !== null && !isOAuthAction(rawAction)) {
    throw new InvalidOAuthRequestInputError();
  }
  const action = safeAuthAction(rawAction);
  if (!isActiveOAuthActionCapabilityRequest(action, capabilities)) {
    throw new InvalidOAuthRequestInputError();
  }
  if (
    !hasValidLoginSelectionContinuationBinding(
      next,
      continuation,
      intent ?? null,
      action,
      capabilities,
    )
  ) throw new InvalidOAuthRequestInputError();
  const rawName = singleSearchValue(url.searchParams, "name");
  const targetName = safeTargetName(rawName);
  if (rawName !== null && !targetName) {
    throw new InvalidOAuthRequestInputError();
  }
  const permissionState = optionalEnum(
    singleSearchValue(url.searchParams, "permission"),
    ["denied", "failed", "partial", "concurrent", "required"] as const,
  );
  const createErrorRaw = singleSearchValue(url.searchParams, "create_error");
  if (createErrorRaw !== null && !isAccountCreationError(createErrorRaw)) {
    throw new InvalidOAuthRequestInputError();
  }
  return {
    next,
    initialHandle,
    intent,
    requestedMode: mode === "create" ? "create" as const : "signin" as const,
    choosingAnotherAccount: choose === "another",
    manualAccountEntry: entry === "manual",
    continuation,
    capabilities,
    action,
    targetName,
    permissionState,
    createError: isAccountCreationError(createErrorRaw) ? createErrorRaw : null,
  };
}

/** Old picker sign-in links now return to the single inline account entry. */
export function loginSelectionSignInRedirect(
  request: ReturnType<typeof readSignInAuthorizationRequest>,
): string | null {
  if (
    request.requestedMode !== "signin" ||
    request.continuation !== "login_selection"
  ) return null;
  if (
    !hasValidLoginSelectionContinuationBinding(
      request.next,
      request.continuation,
      request.intent ?? null,
      request.action,
      request.capabilities,
    )
  ) return null;
  const source = new URL(request.next!, "https://login.invalid");
  const picker = new URL(
    loginRequestToPath(readLoginRequest(source)),
    source.origin,
  );
  if (
    request.choosingAnotherAccount || request.manualAccountEntry ||
    request.initialHandle || request.permissionState === "failed" ||
    request.permissionState === "denied"
  ) {
    picker.searchParams.set("entry", "manual");
  }
  if (request.initialHandle) {
    picker.searchParams.set("handle", request.initialHandle);
  }
  const error = source.searchParams.get("login_error") ??
    (request.permissionState === "denied"
      ? "authorization_cancelled"
      : request.permissionState === "failed"
      ? "authorization_failed"
      : null);
  if (error) picker.searchParams.set("login_error", error);
  return `${picker.pathname}${picker.search}`;
}

function safeAuthAction(raw: string | null): OAuthAction {
  return isOAuthAction(raw) ? raw : "account";
}

function safeTargetName(raw: string | null): string | null {
  return safeOAuthTargetName(raw) ?? null;
}

export function SignInPageContent(
  {
    account,
    currentAccountIdentity,
    mode,
    next,
    intent,
    capabilities,
    action,
    targetName,
    permissionState,
    choosingAnotherAccount,
    manualAccountEntry,
    continuation,
    allowAccountCreation,
    initialHandle,
    editing = false,
    returnAppName,
    createAccountHosts,
    createAccountHostsUnavailable,
    createAccountHostsEndpoint,
    createAccountError,
    createAccountCancelled = false,
    oauthConfigured,
  }: {
    account: ReturnType<typeof buildAccountMenuProps>;
    currentAccountIdentity?: {
      displayName: string | null;
      avatarUrl: string;
    } | null;
    mode: "signin" | "create";
    next: string;
    intent?: "user" | "project";
    capabilities: OAuthCapability[];
    action: OAuthAction;
    targetName: string | null;
    permissionState: string | null;
    choosingAnotherAccount: boolean;
    manualAccountEntry?: boolean;
    continuation?: "login_selection";
    allowAccountCreation: boolean;
    initialHandle?: string;
    editing?: boolean;
    returnAppName?: string;
    createAccountHosts: CreateAccountHostOption[];
    createAccountHostsUnavailable: boolean;
    createAccountHostsEndpoint: string;
    createAccountError: string | null;
    createAccountCancelled?: boolean;
    oauthConfigured: boolean;
  },
) {
  const copy = authActionCopy(action, targetName);
  // Claiming a host we've never seen starts with someone who lives on it.
  const addsHost = /^\/hosts\/claim(\?|$)/.test(next);
  const signedInUser = shouldUseExistingAccount(
      mode,
      choosingAnotherAccount,
    )
    ? account.user
    : null;
  const createMode = mode === "create";
  const backNavigation = contextualAuthorizationBackNavigation(
    next,
    action,
    choosingAnotherAccount,
  );
  const chooserAccounts = choosingAnotherAccount && account.user
    ? account.rememberedAccounts.filter(({ did }) => did !== account.user?.did)
    : account.rememberedAccounts;
  const showsSavedAccounts = !createMode && !signedInUser && oauthConfigured &&
    chooserAccounts.length > 0;
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} sky />
        <main id="main-content" class="page page-screen page-wallpaper">
          <Sky />
          <div
            class={createMode ? "screen screen-wide" : "screen"}
            data-signin-page-copy="true"
            data-initial-mode={mode}
          >
            <WindowBar
              navigation={backNavigation && (
                <WindowBack
                  href={backNavigation.href}
                  label={backNavigation.label}
                  text={SHORT_BACK_LABELS[backNavigation.label] ?? "Back"}
                />
              )}
            >
              {showsSavedAccounts && <EditSavedAccounts editing={editing} />}
              {createMode && next !== WELCOME_PATH && (
                <a
                  class="gel gel-silver gel-sm"
                  href={existingAccountHref({
                    returnTo: next,
                    intent,
                    capabilities,
                    action,
                    targetName: targetName ?? undefined,
                    continuation,
                  })}
                  aria-label="Login to an account you already have"
                >
                  Login
                </a>
              )}
            </WindowBar>
            <div class="screen-body">
              {!signedInUser && (
                <h1>{createMode ? "Create Account" : "Login"}</h1>
              )}
              {signedInUser
                ? (
                  <header class="screen-hero">
                    <h1>Additional Permission Required</h1>
                    <p>{copy.upgradeBody(signedInUser.handle)}</p>
                  </header>
                )
                : !createMode && (
                  <p class="screen-intro">
                    {addsHost
                      ? `Use an account that lives on ${
                        targetName ?? "that host"
                      }.`
                      : copy.signInBody}
                  </p>
                )}
              {!createMode && permissionStatusCopy(permissionState) && (
                <p
                  class={permissionState === "denied"
                    ? "notice"
                    : "notice notice-bad"}
                  role={permissionState === "denied" ? "status" : "alert"}
                >
                  {permissionStatusCopy(permissionState)}
                </p>
              )}
              {createMode
                ? (
                  <SignInForm
                    mode="create"
                    returnAppName={returnAppName}
                    returnTo={next}
                    intent={intent}
                    capabilities={capabilities}
                    action={action}
                    targetName={targetName ?? undefined}
                    continuation={continuation}
                    createAccountHosts={createAccountHosts}
                    createAccountHostsEndpoint={createAccountHostsEndpoint}
                    createAccountError={createAccountError ??
                      (!oauthConfigured
                        ? "Account creation is temporarily unavailable on this deployment. You can still review the available hosts and try again shortly."
                        : null)}
                    createAccountCancelled={createAccountCancelled}
                    createAccountHostsUnavailable={createAccountHostsUnavailable}
                    createAccountStartUnavailable={!oauthConfigured}
                    rich
                  />
                )
                : !oauthConfigured
                ? (
                  <p class="notice" role="status">
                    Login isn’t available here yet. Try again shortly.
                  </p>
                )
                : signedInUser
                ? (
                  <PermissionUpgradeForm
                    user={signedInUser}
                    host={knownAccountHostForPicker(
                      account.accountHost?.endpoint,
                    )}
                    displayName={currentAccountIdentity?.displayName ?? null}
                    avatarUrl={currentAccountIdentity?.avatarUrl ??
                      `/api/registry/avatar/${
                        encodeURIComponent(signedInUser.did)
                      }`}
                    returnTo={next}
                    intent={intent}
                    capabilities={capabilities}
                    action={action}
                    targetName={targetName}
                    continuation={continuation}
                  />
                )
                : (
                  <SignInForm
                    returnTo={next}
                    intent={intent}
                    capabilities={capabilities}
                    action={action}
                    targetName={targetName ?? undefined}
                    rememberedAccounts={chooserAccounts}
                    initialHandle={initialHandle}
                    continuation={continuation}
                    chooseAnotherAccount={choosingAnotherAccount}
                    manualAccountEntry={manualAccountEntry}
                    allowAccountCreation={allowAccountCreation && !addsHost}
                    editable
                    rich
                  />
                )}
              <AuthorizationExitLink
                permissionState={permissionState}
                returnTo={next}
                action={action}
                loggedIn={Boolean(account.user)}
                choosing={choosingAnotherAccount}
              />
            </div>
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

/** The button already points back, and there isn't room to say so twice. */
const SHORT_BACK_LABELS: Record<string, string> = {
  "Back to host": "Host",
  "Back to host management": "Host",
  "Back to claim": "Claim",
  "Back to transfer": "Transfer",
  "Back to search": "Back",
};

export function contextualAuthorizationBackNavigation(
  returnTo: string,
  action: OAuthAction,
  returnToClaim = false,
): { href: string; label: string } | null {
  if (
    action !== "host_claim" && action !== "host_transfer" &&
    action !== "host_manage"
  ) return null;
  if (!isSafeRelativePath(returnTo)) return null;
  try {
    const url = new URL(returnTo, "https://atmosphere.invalid");
    if (url.pathname === "/hosts/claim") {
      return { href: returnTo, label: "Back to search" };
    }
    const match = /^\/hosts\/([^/]+)\/(?:claim|manage)$/.exec(url.pathname);
    if (!match) return null;
    const hostNavigation = appDetailBackNavigation(`/hosts/${match[1]}`);
    if (hostNavigation.label !== "Back to host") return null;
    if (returnToClaim && action !== "host_manage") {
      return {
        href: `${url.pathname}${url.search}${url.hash}`,
        label: action === "host_transfer"
          ? "Back to transfer"
          : "Back to claim",
      };
    }
    // One that was looked up may not have a page to go back to.
    if (url.searchParams.get("from") === "detected") {
      return { href: "/hosts/claim", label: "Back to search" };
    }
    return action === "host_transfer"
      ? {
        href: `${hostNavigation.href}/manage`,
        label: "Back to host management",
      }
      : hostNavigation;
  } catch {
    return null;
  }
}

export function PermissionUpgradeForm(
  {
    host,
    user,
    displayName,
    avatarUrl,
    returnTo,
    intent,
    capabilities,
    action,
    targetName,
    continuation,
  }: {
    host?: HostHint | null;
    user: { did: string; handle: string };
    displayName?: string | null;
    avatarUrl?: string | null;
    returnTo: string;
    intent?: "user" | "project";
    capabilities: readonly OAuthCapability[];
    action: OAuthAction;
    targetName: string | null;
    continuation?: "login_selection";
  },
) {
  const addsRepositoryPermission = capabilities.some((capability) =>
    capability !== "identity"
  );
  return (
    <div class="signin-upgrade-panel">
      <h2 class="list-title">Currently Signed In</h2>
      <div class="list">
        <div class="cell signin-account-row">
          <span
            class="signin-account-avatar"
            data-initial={user.handle.slice(0, 1)}
            aria-hidden="true"
          >
            <span class="signin-account-avatar-fallback">
              {user.handle.slice(0, 1).toUpperCase()}
            </span>
            {avatarUrl && (
              <img
                src={avatarUrl}
                alt=""
                loading="eager"
                decoding="async"
                width={38}
                height={38}
              />
            )}
          </span>
          <span class="signin-account-copy">
            <strong>{displayName || "Atmosphere account"}</strong>
            <span>
              <AtmosphereHandle handle={user.handle} />
            </span>
          </span>
        </div>
      </div>
      <form
        method="GET"
        action="/oauth/login"
        class="signin-form"
        data-account-host={host?.host}
        data-submit-once="true"
      >
        <input type="hidden" name="handle" value={user.did} />
        <input type="hidden" name="next" value={returnTo} />
        {intent && <input type="hidden" name="intent" value={intent} />}
        <input type="hidden" name="action" value={action} />
        {continuation && (
          <input
            type="hidden"
            name="continuation"
            value={continuation}
          />
        )}
        {targetName && <input type="hidden" name="name" value={targetName} />}
        {capabilities.map((capability) => (
          <input type="hidden" name="capability" value={capability} />
        ))}
        <button
          type="submit"
          class="gel gel-block"
          data-pending-label={host
            ? `Opening ${host.displayName}…`
            : "Opening sign-in…"}
        >
          <span data-submit-once-label>
            {addsRepositoryPermission
              ? "Approve and Continue"
              : "Confirm and Continue"}
          </span>
        </button>
        <SignInReturn host={host} approval />
      </form>
      <form
        method="GET"
        action="/oauth/add-account"
        class="list signin-upgrade-other-account"
        data-submit-once="true"
      >
        <input type="hidden" name="next" value={returnTo} />
        {intent && <input type="hidden" name="intent" value={intent} />}
        <input type="hidden" name="action" value={action} />
        {continuation && (
          <input
            type="hidden"
            name="continuation"
            value={continuation}
          />
        )}
        {targetName && <input type="hidden" name="name" value={targetName} />}
        {capabilities.map((capability) => (
          <input type="hidden" name="capability" value={capability} />
        ))}
        <button
          type="submit"
          class="cell cell-go signin-account-row"
          data-pending-label="Opening…"
        >
          <span
            class="signin-account-avatar signin-account-avatar--plus"
            aria-hidden="true"
          >
            +
          </span>
          <span class="signin-account-copy">
            <strong>Use Another Account</strong>
            <span data-submit-once-label>
              Choose a saved account or enter another handle
            </span>
          </span>
        </button>
      </form>
    </div>
  );
}

export function shouldUseExistingAccount(
  mode: "signin" | "create",
  choosingAnotherAccount = false,
): boolean {
  return mode !== "create" && !choosingAnotherAccount;
}

export function AuthorizationExitLink(
  {
    permissionState,
    returnTo,
    action,
    loggedIn = false,
    choosing = false,
  }: {
    permissionState: string | null;
    returnTo: string;
    action: OAuthAction;
    loggedIn?: boolean;
    /** They asked for another account, and may prefer the one they have. */
    choosing?: boolean;
  },
) {
  if (
    !(loggedIn && choosing) && permissionState !== "denied" &&
    permissionState !== "partial" &&
    permissionState !== "concurrent" && permissionState !== "required" &&
    permissionState !== "failed"
  ) return null;
  return (
    <a
      href={oauthAuthorizationExitHref(returnTo, action, loggedIn)}
      class="gel gel-silver gel-block"
    >
      Not Now
    </a>
  );
}

export function signedInAuthHeading(
  capabilities: readonly OAuthCapability[],
): string {
  return capabilities.some((capability) => capability !== "identity")
    ? "Approve access to continue"
    : "Confirm your account";
}

/** Retained for focused authorization-copy tests and image-editor prompts. */
export function authMediaContext(
  capabilities: readonly OAuthCapability[],
): string | null {
  return capabilities.includes("media")
    ? "This includes image uploads for the app or host profile."
    : null;
}

export function permissionStatusCopy(state: string | null): string | null {
  if (state === "denied") return "You canceled sign-in. Nothing changed.";
  if (state === "failed") {
    return "Sign-in could not be completed. Check the handle and try again.";
  }
  if (state === "concurrent") {
    return "Your account changed while this was open. Continue once more to finish safely.";
  }
  if (state === "partial") {
    return "Your account host did not approve everything needed. Try again or choose another account.";
  }
  return null;
}

async function loadCreateAccountHosts(
  app: LoginApp | null,
): Promise<{ hosts: CreateAccountHostOption[]; unavailable: boolean }> {
  return await listCreateAccountHostOptions({ app }).then((hosts) => ({
    hosts,
    unavailable: false,
  })).catch(() => {
    console.warn("[signin] account host discovery failed");
    return { hosts: [], unavailable: true };
  });
}

/** For someone sent here by an app, so it looks like the rest of its login. */
async function renderCreateAccountForApp(
  next: string,
  createError: AccountCreationError | null,
): Promise<Response> {
  const request = readLoginRequest(new URL(next, "https://local.invalid"));
  const path = loginRequestToPath(request);
  const resolved = await resolveLoginAppForRequest(request).catch(() => null);
  // The picker knows how to say what's wrong.
  if (!resolved) {
    return new Response(null, {
      status: 303,
      headers: { location: path, "cache-control": "no-store" },
    });
  }
  const { app, returnUri } = resolved;
  const { hosts, unavailable } = await loadCreateAccountHosts(app);
  const available = isOAuthConfigured();
  const message = accountCreationErrorMessage(createError);
  return await renderLoginPage(
    <HostChooser
      app={loginAppView(app, returnUri)}
      path={path}
      cancelHref={pickerCancelHref(app.clientId, request, returnUri)}
      hosts={available
        ? hosts.map((host) => ({
          ...host,
          signupHref: createAccountHostHref(
            host,
            path,
            undefined,
            ["identity"],
            undefined,
            undefined,
            "login_selection",
          ),
        }))
        : []}
      unavailable={unavailable || !available}
      searchPath={`${createAccountHostsEndpointForNext(path, app)}&`}
      retryHref={createAccountPath(path)}
      notice={message
        ? { message, bad: createError !== "authorization_cancelled" }
        : null}
    />,
  );
}

function pickerClientIdFromNext(next: string | null): string | null {
  if (!next) return null;
  try {
    const url = new URL(next, "https://local.invalid");
    if (url.pathname !== "/login/select") return null;
    const clientId = url.searchParams.get("client_id")?.trim() ?? "";
    return clientId && clientId.length <= 2048 ? clientId : null;
  } catch {
    return null;
  }
}

async function createAccountAppForNext(
  next: string | null,
): Promise<LoginApp | null> {
  const clientId = pickerClientIdFromNext(next);
  if (!clientId || !next) return null;
  try {
    const request = readLoginRequest(new URL(next, "https://local.invalid"));
    return (await resolveLoginAppForRequest(request)).app;
  } catch {
    return null;
  }
}

function createAccountHostsEndpointForNext(
  next: string | null,
  app: LoginApp | null,
): string {
  const clientId = pickerClientIdFromNext(next);
  return clientId && app?.clientId === clientId
    ? `/api/login/account-hosts?client_id=${encodeURIComponent(clientId)}`
    : "/api/login/account-hosts";
}

export function pickerClientIdFromNextForTest(next: string | null) {
  return pickerClientIdFromNext(next);
}
