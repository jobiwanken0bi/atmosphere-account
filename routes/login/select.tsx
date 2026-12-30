/**
 * The account picker every app's login goes through. It shows the accounts
 * saved in this browser and sends the app the one that's chosen, or takes
 * someone to their host first.
 */
import { define, type State } from "../../utils.ts";
import AccountPicker, {
  createAccountPath,
  loginAppView,
  type PickerAccount,
  type PickerNotice,
} from "../../components/login/AccountPicker.tsx";
import {
  EXPIRED_LOGIN,
  type LoginMessage,
  loginMessageResponse,
  renderLoginPage,
  tooManyLogins,
  unavailableLogin,
} from "../../components/login/LoginPage.tsx";
import { normalizeSignInHandleHint } from "../../lib/signin-handle.ts";
import {
  appendSelectionToReturnUri,
  getLoginAppForPicker,
  type LoginRequest,
  LoginRequestError,
  loginRequestToPath,
  readLoginRequest,
  resolveLoginAppForRequest,
  signLoginSelection,
} from "../../lib/atmosphere-login.ts";
import { proxyAppviewPageResponse } from "../../lib/appview-client.ts";
import { loginPickerOriginForRequest } from "../../lib/atmosphere-origins.ts";
import { isOAuthConfigured } from "../../lib/oauth.ts";
import {
  refreshRememberedAccountCookies,
  type RememberedAccount,
  resignRememberedAccounts,
} from "../../lib/remembered-accounts.ts";
import { checkProxyAwareRateLimit } from "../../lib/rate-limit.ts";
import { within } from "../../lib/short-memory.ts";
import { lookUpIdentity } from "../../lib/login-lookup.ts";
import {
  countLogin,
  failureCode,
  type LoginStage,
} from "../../lib/login-metrics.ts";
import {
  createLoginSelectionIntent,
  readLoginSelectionIntent,
} from "../../lib/login-selection-intent.ts";

const MAX_PICKER_QUERY_BYTES = 16_384;
const PICKER_SELECTION_PARAM = "selection";
const CHECKED_FOR_SEC = 24 * 60 * 60;
/** How long a handle we knew still counts while it can't be looked up. */
const LAST_KNOWN_SEC = 7 * CHECKED_FOR_SEC;
const LOOKUP_MS = 1_500;

interface PickerContext {
  req: Request;
  state: State;
  url: URL;
}

export const handler = define.handlers({
  async GET(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      () => {
        console.error("[appview] Login with Atmosphere proxy failed");
        return loginMessageResponse(unavailableLogin(ctx.url), 503);
      },
    );
    if (proxied) return proxied;

    const choice = ctx.url.searchParams.get(PICKER_SELECTION_PARAM);
    const stage = choice ? "choose" : "open";
    try {
      // Whole offices and phone networks share an address, so this only stops
      // floods. Neither step writes anything, so counting in memory is enough.
      const limited = await checkProxyAwareRateLimit(ctx.req, {
        scope: choice ? "login-picker-selection" : "login-picker-open",
        capacity: choice ? 300 : 600,
        refillMs: 60_000,
      });
      if (!limited.ok) {
        countLogin(stage, "rate_limited");
        return await loginMessageResponse(tooManyLogins(ctx.url), 429, {
          "retry-after": String(limited.retryAfter),
        });
      }
      if (ctx.url.search.length > MAX_PICKER_QUERY_BYTES) {
        return await loginMessageResponse(EXPIRED_LOGIN, 414);
      }
      return choice
        ? await finishChoice(ctx, choice)
        : await resignRememberedAccounts(ctx.req, await showPicker(ctx));
    } catch (error) {
      const { message, status } = pickerFailure(error, ctx.url, stage);
      return await loginMessageResponse(message, status);
    }
  },
});

/** Send the app the account they chose. */
async function finishChoice(
  ctx: PickerContext,
  choice: string,
): Promise<Response> {
  const selection = await readLoginSelectionIntent(choice);
  if (!selection) {
    countLogin("choose", "link_unreadable");
    return await loginMessageResponse({ ...EXPIRED_LOGIN, goBack: true }, 403);
  }
  const { request, did, expired } = selection;
  // Both of these are put right by choosing again, so go straight there.
  if (expired) return pickerRedirect(request, "choice_expired");
  const selected = getPickerAccounts(ctx.state).find((account) =>
    account.did === did
  );
  if (!selected) return pickerRedirect(request, "account_missing");

  const { app, returnUri } = await resolveLoginAppForRequest(request, {
    getLoginApp: getLoginAppForPicker,
  });
  const account = await checkedAccount(selected);
  const issuer = loginPickerOriginForRequest(ctx.url, ctx.req.headers);
  const { token } = await signLoginSelection({
    app,
    did,
    handle: account.handle,
    issuer,
    pdsUrl: account.pdsUrl,
    returnUri: returnUri.toString(),
    state: request.state,
    scope: request.scope,
  });
  const response = redirect(appendSelectionToReturnUri({
    returnUri,
    clientId: app.clientId,
    did,
    handle: account.handle,
    issuer,
    state: request.state,
    token,
  }));
  // Last used goes first, so a full list drops the one nobody uses. Signing it
  // again also gives the list another year. Without a working handle, it keeps
  // the name they know it by.
  const saved = getPickerAccounts(ctx.state);
  const lookedUp = account !== selected && account.checkedAt !== undefined &&
    account.handle !== did;
  if (lookedUp || saved[0] !== selected) {
    const accounts = [
      lookedUp ? account : selected,
      ...saved.filter((other) => other !== selected),
    ];
    for (const cookie of await refreshRememberedAccountCookies(accounts)) {
      response.headers.append("set-cookie", cookie);
    }
  }
  countLogin("choose", account.handle === did ? "ok_no_handle" : "ok");
  return response;
}

/** An account can stay saved for a year, and apps are told its handle has been
 * checked. While lookups are down, the last one we knew does for a week. After
 * that its DID stands in, as it does for any account without a working handle. */
async function checkedAccount(
  saved: RememberedAccount,
): Promise<RememberedAccount> {
  const now = Math.floor(Date.now() / 1000);
  const age = now - (saved.checkedAt ?? 0);
  if (age < CHECKED_FOR_SEC) return saved;
  const found = await within(lookUpIdentity(saved.did), LOOKUP_MS)
    .catch(() => null);
  if (found?.uncheckedHandle === saved.handle && age < LAST_KNOWN_SEC) {
    return { did: saved.did, handle: saved.handle, pdsUrl: found.pdsUrl };
  }
  return found
    ? { ...saved, handle: found.handle, pdsUrl: found.pdsUrl, checkedAt: now }
    : {
      did: saved.did,
      handle: age < LAST_KNOWN_SEC ? saved.handle : saved.did,
    };
}

async function showPicker(ctx: PickerContext): Promise<Response> {
  const request = readLoginRequest(ctx.url);
  const { app, returnUri } = await resolveLoginAppForRequest(request, {
    getLoginApp: getLoginAppForPicker,
  });
  const path = loginRequestToPath(request);
  const search = ctx.url.searchParams;
  // The path leaves this out, so "Log In" over there opens the picker.
  if (search.get("prompt") === "create") {
    countLogin("open", "ok_create");
    return redirect(createAccountPath(path));
  }
  const accounts: PickerAccount[] = await Promise.all(
    getPickerAccounts(ctx.state).map(async (account) => ({
      ...account,
      href: await pickerSelectionPath(request, account.did),
    })),
  );
  const notice = pickerNotice(search.get("login_error"));
  const response = await renderLoginPage(
    <AccountPicker
      app={loginAppView(app, returnUri)}
      path={path}
      cancelHref={pickerCancelHref(app.clientId, request, returnUri)}
      accounts={accounts}
      notice={notice}
      entryOpen={search.get("entry") === "manual" || !!notice?.aboutHandle}
      handle={normalizeSignInHandleHint(search.get("handle"))}
      editing={search.get("edit") === "1"}
      available={isOAuthConfigured()}
    />,
  );
  countLogin("open", "ok");
  return response;
}

function redirect(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location, "cache-control": "no-store" },
  });
}

function pickerRedirect(request: LoginRequest, error: string): Response {
  countLogin("choose", error);
  return redirect(
    `${loginRequestToPath(request)}&${new URLSearchParams({
      login_error: error,
    })}`,
  );
}

function pickerFailure(
  error: unknown,
  url: URL,
  stage: LoginStage,
): { message: LoginMessage; status: number } {
  if (!(error instanceof LoginRequestError)) {
    const code = failureCode(error);
    countLogin(stage, `unavailable_${code}`);
    console.error(
      `[login] picker request failed: ${
        error instanceof Error ? error.name : typeof error
      } ${code}`,
    );
    return { message: unavailableLogin(url), status: 503 };
  }
  countLogin(stage, error.reason, error.registeredClientId);
  return {
    status: error.status,
    message: error.reason === "app_blocked"
      ? {
        title: "App Unavailable",
        message: "This app can’t use Login with Atmosphere.",
        goBack: true,
      }
      : error.forDeveloper
      ? {
        title: "This App’s Login Isn’t Working",
        message: "Its developer needs to fix it. Go back and try again later.",
        goBack: true,
        developerNote: error.message.replace(/\.$/, ""),
      }
      : { title: "That Didn’t Work", message: error.message },
  };
}

/** Back to the app, saying nobody was chosen. */
export function pickerCancelHref(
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

export function pickerNotice(error: string | null): PickerNotice | null {
  switch (error) {
    case "authorization_cancelled":
      return {
        message: "You canceled at your host. Nothing was shared.",
      };
    case "handle_not_found":
      return {
        message: "We couldn’t find that handle. Check the spelling.",
        bad: true,
        aboutHandle: true,
      };
    case "host_unavailable":
      return {
        message: "That account’s host isn’t responding. Try again in a minute.",
        bad: true,
        aboutHandle: true,
      };
    case "authorization_failed":
      return {
        message: "Your host couldn’t log you in. Try again.",
        bad: true,
      };
    case "choice_expired":
      return {
        message: "This was open for a while. Choose your account again.",
      };
    case "account_missing":
      return {
        message: "That account isn’t saved in this browser anymore. " +
          "Choose another, or log in to it again.",
      };
    default:
      return null;
  }
}

export async function pickerSelectionPath(
  request: LoginRequest,
  did: string,
): Promise<string> {
  return `/login/select?${new URLSearchParams({
    [PICKER_SELECTION_PARAM]: await createLoginSelectionIntent(request, did),
  })}`;
}

/** Only what this browser saved. Being logged in to our own site is separate. */
export function getPickerAccounts(state: State): RememberedAccount[] {
  return state.rememberedAccounts ?? [];
}
