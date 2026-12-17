import { define, type State } from "../../utils.ts";
import { normalizeSignInHandleHint } from "../../lib/signin-handle.ts";
import PickerAccountRow from "../../components/PickerAccountRow.tsx";
import {
  EditSavedAccounts,
  RemoveSavedAccounts,
} from "../../components/SavedAccounts.tsx";
import { knownAccountHostForPicker } from "../../lib/account-hosts.ts";
import { savedAccountPicture } from "../../lib/avatar.ts";
import { siteOrigin } from "../../lib/env.ts";
import Sky from "../../components/Sky.tsx";
import SignInForm from "../../islands/SignInForm.tsx";
import AccountEntryDisclosure from "../../components/AccountEntryDisclosure.tsx";
import {
  appendSelectionToReturnUri,
  type LoginApp,
  loginAppStatusLabel,
  type LoginRequest,
  LoginRequestError,
  loginRequestToPath,
  readLoginRequest,
  resolveLoginAppForRequest,
  signLoginSelection,
} from "../../lib/atmosphere-login.ts";
import {
  proxyAppviewApiResponse,
  proxyAppviewPageResponse,
} from "../../lib/appview-client.ts";
import { loginPickerOriginForRequest } from "../../lib/atmosphere-origins.ts";
import { isOAuthConfigured } from "../../lib/oauth.ts";
import {
  browserHandoffDocument,
  browserHandoffError,
  browserHandoffResponse,
  wantsBrowserHandoffJson,
} from "../../lib/browser-handoff.ts";
import {
  checkDurableRateLimit,
  checkProxyAwareRateLimit,
} from "../../lib/rate-limit.ts";
import {
  readFormDataRequestWithLimit,
  rejectLargeRequest,
  RequestBodyTooLargeError,
} from "../../lib/security.ts";
import {
  createLoginSelectionIntent,
  readLoginSelectionIntent,
} from "../../lib/login-selection-intent.ts";

interface PickerAccount {
  did: string;
  handle: string;
  pdsUrl?: string | null;
  avatarCid?: string | null;
  selectionPath?: string;
}

interface PickerPageProps {
  app: LoginApp | null;
  request: LoginRequest | null;
  selectPath: string | null;
  pickerAccounts: PickerAccount[];
  cancelHref: string | null;
  loginError: string | null;
  /** They changed their mind, which isn't an error. */
  loginCancelled?: boolean;
  error: string | null;
  /** The app's developer has to fix it. */
  errorForDeveloper?: boolean;
  status: number;
  accountEntryOpen?: boolean;
  initialHandle?: string;
  editing?: boolean;
}

const MAX_PICKER_FORM_BYTES = 16_384;
const PICKER_SELECTION_PARAM = "selection";
const PICKER_SELECTION_RATE_LIMIT = {
  scope: "login-picker-selection",
  capacity: 30,
  refillMs: 60_000,
} as const;

export const handler = define.handlers({
  async GET(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      (err) => appviewUnavailable("login picker page", err),
    );
    if (proxied) return proxied;

    const opened = await checkProxyAwareRateLimit(ctx.req, {
      scope: "login-picker-open",
      capacity: 60,
      refillMs: 60_000,
    });
    if (!opened.ok) {
      return browserHandoffError(
        "Too many account picker attempts. Try again soon.",
        429,
        false,
        { "retry-after": String(opened.retryAfter) },
      );
    }

    const intent = ctx.url.searchParams.get(PICKER_SELECTION_PARAM);
    const show = (props: PickerPageProps) =>
      ctx.render(<LoginPickerPage {...props} />, {
        status: props.status,
        headers: { "cache-control": "no-store" },
      });
    if (intent) {
      const result = await handleIntentSelection(ctx, intent);
      return result instanceof Response ? result : await show(result);
    }
    return await show(await buildPickerPageProps(ctx));
  },

  async POST(ctx) {
    const proxied = await proxyAppviewApiResponse(ctx.url, ctx.req).catch(
      (err) => appviewUnavailable("login picker selection", err),
    );
    if (proxied) return proxied;

    const wantsJson = wantsBrowserHandoffJson(ctx.req);
    let request: LoginRequest;
    try {
      const limited = await checkDurableRateLimit(
        ctx.req,
        PICKER_SELECTION_RATE_LIMIT,
      );
      if (!limited.ok) {
        return browserHandoffError(
          "Too many account picker attempts. Try again soon.",
          429,
          wantsJson,
          { "retry-after": String(limited.retryAfter) },
        );
      }
      const large = rejectLargeRequest(ctx.req, MAX_PICKER_FORM_BYTES);
      if (large) return large;
      if (ctx.url.search.length > MAX_PICKER_FORM_BYTES) {
        return browserHandoffError("request URL too large", 414, wantsJson);
      }
      const form = await optionalFormData(ctx.req);
      const browserDocument = inputValue(ctx.url, form, "handoff") ===
          "browser" && !wantsJson;
      request = readLoginRequestFromInput(ctx.url, form);
      const { app, returnUri } = await resolveLoginAppForRequest(request);
      const pickerAccounts = getPickerAccounts(ctx.state);
      const issuer = loginPickerOriginForRequest(ctx.url, ctx.req.headers);
      const did = inputValue(ctx.url, form, "did").trim();
      const selected = pickerAccounts.find((account) => account.did === did);
      if (!selected) {
        return browserHandoffError(
          "account not available in this browser",
          403,
          wantsJson,
        );
      }
      const { token } = await signLoginSelection({
        app,
        did: selected.did,
        handle: selected.handle,
        issuer,
        pdsUrl: selected.pdsUrl,
        returnUri: returnUri.toString(),
        state: request.state,
        scope: request.scope,
      });
      const redirectUrl = appendSelectionToReturnUri({
        returnUri,
        clientId: app.clientId,
        did: selected.did,
        handle: selected.handle,
        issuer,
        state: request.state,
        token,
      });
      return browserDocument
        ? browserHandoffDocument(redirectUrl, { allowLoopbackCallback: true })
        : browserHandoffResponse(redirectUrl, { json: wantsJson });
    } catch (err) {
      if (err instanceof RequestBodyTooLargeError) {
        return browserHandoffError(
          "request body too large",
          413,
          wantsJson,
        );
      }
      const { message, status } = safePickerFailure(err);
      return browserHandoffError(message, status, wantsJson);
    }
  },
});

function appviewUnavailable(_scope: string, _err: unknown): Response {
  console.error("[appview] Login with Atmosphere proxy failed");
  return new Response("Login with Atmosphere is temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}

async function optionalFormData(req: Request): Promise<FormData> {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType) return new FormData();
  return await readFormDataRequestWithLimit(req, MAX_PICKER_FORM_BYTES) ??
    new FormData();
}

function inputValue(sourceUrl: URL, form: FormData, key: string): string {
  const formValue = form.get(key);
  return typeof formValue === "string"
    ? formValue
    : sourceUrl.searchParams.get(key) ?? "";
}

function readLoginRequestFromInput(
  sourceUrl: URL,
  form: FormData,
): LoginRequest {
  const requestUrl = new URL("https://local.invalid/login/select");
  for (const key of ["client_id", "return_uri", "state", "scope"]) {
    const value = inputValue(sourceUrl, form, key);
    if (value) requestUrl.searchParams.set(key, value);
  }
  return readLoginRequest(requestUrl);
}

async function handleIntentSelection(
  ctx: { req: Request; state: State; url: URL },
  intent: string,
): Promise<Response | PickerPageProps> {
  try {
    const limited = await checkDurableRateLimit(
      ctx.req,
      PICKER_SELECTION_RATE_LIMIT,
    );
    if (!limited.ok) {
      return browserHandoffError(
        "Too many account picker attempts. Try again soon.",
        429,
        false,
        { "retry-after": String(limited.retryAfter) },
      );
    }
    if (ctx.url.search.length > MAX_PICKER_FORM_BYTES) {
      return browserHandoffError("request URL too large", 414, false);
    }
    const selection = await readLoginSelectionIntent(intent);
    if (!selection) {
      return pickerFailureProps({
        message:
          "This account choice has expired. Return to the app and try again.",
        status: 403,
      });
    }
    return await completePickerSelection(
      ctx,
      selection.request,
      selection.did,
      {
        json: false,
        browserDocument: false,
      },
    );
  } catch (err) {
    return pickerFailureProps(safePickerFailure(err));
  }
}

async function completePickerSelection(
  ctx: { req: Request; state: State; url: URL },
  request: LoginRequest,
  did: string,
  options: { json: boolean; browserDocument: boolean },
): Promise<Response> {
  const { app, returnUri } = await resolveLoginAppForRequest(request);
  const selected = getPickerAccounts(ctx.state).find((account) =>
    account.did === did
  );
  if (!selected) {
    return browserHandoffError(
      "account not available in this browser",
      403,
      options.json,
    );
  }
  const issuer = loginPickerOriginForRequest(ctx.url, ctx.req.headers);
  const { token } = await signLoginSelection({
    app,
    did: selected.did,
    handle: selected.handle,
    issuer,
    pdsUrl: selected.pdsUrl,
    returnUri: returnUri.toString(),
    state: request.state,
    scope: request.scope,
  });
  const redirectUrl = appendSelectionToReturnUri({
    returnUri,
    clientId: app.clientId,
    did: selected.did,
    handle: selected.handle,
    issuer,
    state: request.state,
    token,
  });
  return options.browserDocument
    ? browserHandoffDocument(redirectUrl, { allowLoopbackCallback: true })
    : browserHandoffResponse(redirectUrl, { json: options.json });
}

export function readLoginRequestFromInputForTest(
  sourceUrl: URL,
  form = new FormData(),
): LoginRequest {
  return readLoginRequestFromInput(sourceUrl, form);
}

async function buildPickerPageProps(
  ctx: { req: Request; state: State; url: URL },
): Promise<PickerPageProps> {
  try {
    const request = readLoginRequest(ctx.url);
    const { app, returnUri } = await resolveLoginAppForRequest(request);
    const pickerAccounts = await Promise.all(
      getPickerAccounts(ctx.state).map(async (account) => {
        return {
          ...account,
          selectionPath: await createPickerSelectionPath(
            request,
            account.did,
            ctx.url,
          ),
        };
      }),
    );
    return {
      app,
      request,
      selectPath: loginRequestToPath(request),
      pickerAccounts,
      cancelHref: pickerCancelHref(app.clientId, request, returnUri),
      loginError: loginPickerErrorMessage(
        ctx.url.searchParams.get("login_error"),
      ),
      loginCancelled: ctx.url.searchParams.get("login_error") ===
        "authorization_cancelled",
      error: null,
      status: 200,
      accountEntryOpen: ctx.url.searchParams.get("entry") === "manual" ||
        !!ctx.url.searchParams.get("login_error"),
      initialHandle: normalizeSignInHandleHint(
        ctx.url.searchParams.get("handle"),
      ),
      editing: ctx.url.searchParams.get("edit") === "1",
    };
  } catch (err) {
    return pickerFailureProps(safePickerFailure(err));
  }
}

interface PickerFailure {
  message: string;
  status: number;
  forDeveloper?: boolean;
}

function pickerFailureProps(failure: PickerFailure): PickerPageProps {
  return {
    app: null,
    request: null,
    selectPath: null,
    pickerAccounts: [],
    cancelHref: null,
    loginError: null,
    error: failure.message,
    errorForDeveloper: failure.forDeveloper,
    status: failure.status,
  };
}

function safePickerFailure(err: unknown): PickerFailure {
  if (err instanceof LoginRequestError) {
    return {
      message: err.message,
      status: err.status,
      forDeveloper: err.forDeveloper,
    };
  }
  console.error("[login] picker request failed");
  return {
    message:
      "Login with Atmosphere could not complete this request. Return to the app and try again.",
    status: 503,
  };
}

function pickerCancelHref(
  clientId: string,
  request: LoginRequest,
  returnUri: URL,
): string {
  const url = new URL(returnUri);
  url.searchParams.set("error", "access_denied");
  url.searchParams.set(
    "error_description",
    "Login with Atmosphere was cancelled.",
  );
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("state", request.state);
  return url.toString();
}

function loginPickerErrorMessage(value: string | null): string | null {
  if (value === "authorization_cancelled") {
    return "You canceled at your account host. Nothing was shared.";
  }
  return value === "authorization_failed"
    ? "Login could not be completed. Check the handle and try again."
    : null;
}

export function pickerCancelHrefForTest(
  request: LoginRequest,
  input: { clientId: string; returnUri: string },
): string {
  return pickerCancelHref(
    input.clientId,
    request,
    new URL(input.returnUri),
  );
}

async function createPickerSelectionPath(
  request: LoginRequest,
  did: string,
  baseUrl: URL,
): Promise<string> {
  const selectionUrl = new URL("/login/select", baseUrl);
  selectionUrl.searchParams.set(
    PICKER_SELECTION_PARAM,
    await createLoginSelectionIntent(request, did),
  );
  return `${selectionUrl.pathname}${selectionUrl.search}`;
}

export async function pickerSelectionPathForTest(
  request: LoginRequest,
  did: string,
  baseUrl = new URL("https://login.atmosphereaccount.com/login/select"),
): Promise<string> {
  return await createPickerSelectionPath(request, did, baseUrl);
}

/** Only what this browser saved. Being logged in to our own site is separate. */
function getPickerAccounts(state: State): PickerAccount[] {
  return state.rememberedAccounts ?? [];
}

export const pickerAccountsForStateForTest = getPickerAccounts;

export function LoginPickerPage(props: PickerPageProps) {
  const {
    app,
    request,
    selectPath,
    pickerAccounts,
    cancelHref,
    loginError,
    error,
    editing,
  } = props;
  return (
    <div id="page-top" class="login-picker-page">
      <main
        id="main-content"
        class="page-screen page-wallpaper login-picker-section"
      >
        <Sky />
        <div class="screen login-picker-container">
          <div class="screen-bar">
            <h1 class="login-picker-title" aria-label="Login with Atmosphere">
              <span>Login with</span>
              <span class="login-picker-title-brand">
                <img src="/union.svg" alt="" width="36" height="36" />
                <span>Atmosphere</span>
              </span>
            </h1>
            {!error && pickerAccounts.length > 0 && (
              <EditSavedAccounts editing={editing} />
            )}
          </div>
          <div class="screen-body login-picker-card">
            {error || !app || !request || !selectPath || !cancelHref
              ? (
                <LoginPickerError
                  message={error ?? "Invalid login request."}
                  forDeveloper={props.errorForDeveloper}
                />
              )
              : (
                <LoginPickerBody
                  app={app}
                  selectPath={selectPath}
                  pickerAccounts={pickerAccounts}
                  cancelHref={cancelHref}
                  loginError={loginError}
                  loginCancelled={props.loginCancelled}
                  accountEntryOpen={props.accountEntryOpen}
                  initialHandle={props.initialHandle}
                />
              )}
          </div>
        </div>
      </main>
    </div>
  );
}

function LoginPickerBody(
  {
    app,
    selectPath,
    pickerAccounts,
    cancelHref,
    loginError,
    loginCancelled,
    accountEntryOpen,
    initialHandle,
  }: {
    app: LoginApp;
    selectPath: string;
    pickerAccounts: PickerAccount[];
    cancelHref: string;
    loginError: string | null;
    loginCancelled?: boolean;
    accountEntryOpen?: boolean;
    initialHandle?: string;
  },
) {
  const footnote = (
    <p class="list-note login-picker-footnote">
      {pickerAccounts.length > 0
        ? (
          <>
            <bdi>{app.appName}</bdi>{" "}
            will see which account you choose. Your host may then ask you to
            sign in. Your accounts are saved in this browser.
          </>
        )
        : "Your account will be saved in this browser."}{" "}
      <a
        href={`${siteOrigin()}/privacy`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Privacy<span class="sr-only">(opens in a new tab)</span>
      </a>
    </p>
  );
  return (
    <>
      <header class="login-picker-app">
        <AppMark app={app} />
        <div class="login-picker-app-copy">
          <p class="login-picker-label">Continue to</p>
          <h2>{app.appName}</h2>
        </div>
        <StatusPill app={app} />
      </header>
      <PickerTrustNotice app={app} />
      {loginError && (
        <p
          class={loginCancelled ? "notice" : "notice notice-bad"}
          role={loginCancelled ? "status" : "alert"}
        >
          {loginError}
        </p>
      )}

      {pickerAccounts.length > 0
        ? (
          <div class="saved-swap">
            <RemoveSavedAccounts
              accounts={pickerAccounts.map((account) => ({
                did: account.did,
                handle: account.handle,
                pictureUrl: savedAccountPicture(account),
                hostName: knownAccountHostForPicker(account.pdsUrl)
                  ?.displayName,
              }))}
              returnTo={`${selectPath}&edit=1`}
            />
            <div class="saved-picking">
              <div class="login-picker-accounts">
                <div
                  class="list login-picker-account-list"
                  role="group"
                  aria-label="Saved Accounts"
                >
                  {pickerAccounts.map((account) => (
                    <PickerAccountRow
                      key={account.did}
                      account={account}
                      appName={app.appName}
                    />
                  ))}
                </div>
                <AccountEntryDisclosure open={accountEntryOpen}>
                  <SignInForm
                    returnTo={selectPath}
                    returnAppName={app.appName}
                    rememberedAccounts={[]}
                    initialHandle={initialHandle}
                    chooseAnotherAccount
                    rich
                  />
                </AccountEntryDisclosure>
              </div>
              {footnote}
            </div>
          </div>
        )
        : (
          <div class="login-picker-empty">
            {isOAuthConfigured()
              ? (
                <SignInForm
                  returnTo={selectPath}
                  returnAppName={app.appName}
                  rememberedAccounts={[]}
                  initialHandle={initialHandle}
                  chooseAnotherAccount
                  rich
                />
              )
              : (
                <p class="notice" role="status">
                  Login isn’t available here yet. Try again shortly.
                </p>
              )}
            {footnote}
          </div>
        )}
      <a
        class="gel gel-silver gel-block login-picker-cancel"
        href={cancelHref}
        rel="nofollow"
      >
        Cancel and Return to {app.appName}
      </a>
    </>
  );
}

function AppMark({ app }: { app: LoginApp }) {
  return (
    <span class="app-icon login-picker-app-mark" aria-hidden="true">
      {app.logoUri && shouldShowPickerLogo(app)
        ? (
          <img
            src={app.logoUri}
            alt=""
            width="64"
            height="64"
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
          />
        )
        : <b>{app.appName.slice(0, 1).toUpperCase()}</b>}
    </span>
  );
}

function shouldShowPickerLogo(app: LoginApp): boolean {
  return app.status === "trusted" || app.status === "development";
}

function StatusPill({ app }: { app: LoginApp }) {
  return (
    <span class={`login-picker-status is-${app.status}`}>
      {loginAppStatusLabel(app.status)}
    </span>
  );
}

function PickerTrustNotice({ app }: { app: LoginApp }) {
  if (app.status !== "unverified") return null;
  return (
    <p class="notice login-picker-notice">
      <span>
        <strong>Unverified app</strong>{" "}
        This app has not been reviewed by AtmosphereAccount.com yet. Check that
        you recognize the app before continuing. App logos appear after trusted
        review.
      </span>
    </p>
  );
}

function LoginPickerError(
  { message, forDeveloper = false }: {
    message: string;
    /** The app sent something wrong, which only its developer can fix. */
    forDeveloper?: boolean;
  },
) {
  const blocked = message.toLowerCase().includes("blocked");
  return (
    <div class="screen-hero login-picker-error">
      <h2>{blocked ? "App Unavailable" : "That Didn’t Work"}</h2>
      <p>
        {blocked
          ? "This app can’t use Login with Atmosphere."
          : forDeveloper
          ? "This app’s login isn’t set up correctly. Go back to it and try again later."
          : message}
      </p>
      {forDeveloper && !blocked && (
        <p class="list-note">For the app’s developer: {message}.</p>
      )}
    </div>
  );
}
