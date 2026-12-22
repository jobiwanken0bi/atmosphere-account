/**
 * The account picker every app's login goes through. It shows the accounts
 * saved in this browser and sends the app the one that's chosen, or takes
 * someone to their host first.
 */
import { define, type State } from "../../utils.ts";
import AccountPicker, {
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
import type { RememberedAccount } from "../../lib/remembered-accounts.ts";
import { checkProxyAwareRateLimit } from "../../lib/rate-limit.ts";
import {
  createLoginSelectionIntent,
  readLoginSelectionIntent,
} from "../../lib/login-selection-intent.ts";

const MAX_PICKER_QUERY_BYTES = 16_384;
const PICKER_SELECTION_PARAM = "selection";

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

    try {
      const choice = ctx.url.searchParams.get(PICKER_SELECTION_PARAM);
      // Whole offices and phone networks share an address, so this only stops
      // floods. Neither step writes anything, so counting in memory is enough.
      const limited = await checkProxyAwareRateLimit(ctx.req, {
        scope: choice ? "login-picker-selection" : "login-picker-open",
        capacity: choice ? 120 : 240,
        refillMs: 60_000,
      });
      if (!limited.ok) {
        return await loginMessageResponse(tooManyLogins(ctx.url), 429, {
          "retry-after": String(limited.retryAfter),
        });
      }
      if (ctx.url.search.length > MAX_PICKER_QUERY_BYTES) {
        return await loginMessageResponse(EXPIRED_LOGIN, 414);
      }
      return choice ? await finishChoice(ctx, choice) : await showPicker(ctx);
    } catch (error) {
      const { message, status } = pickerFailure(error, ctx.url);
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
    return await loginMessageResponse({ ...EXPIRED_LOGIN, goBack: true }, 403);
  }
  const { request, did, expired } = selection;
  // Both of these are put right by choosing again, so go straight there.
  if (expired) return pickerRedirect(request, "choice_expired");
  const selected = getPickerAccounts(ctx.state).find((account) =>
    account.did === did
  );
  if (!selected) return pickerRedirect(request, "account_missing");

  const { app, returnUri } = await resolveLoginAppForRequest(request);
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
  return redirect(appendSelectionToReturnUri({
    returnUri,
    clientId: app.clientId,
    did: selected.did,
    handle: selected.handle,
    issuer,
    state: request.state,
    token,
  }));
}

async function showPicker(ctx: PickerContext): Promise<Response> {
  const request = readLoginRequest(ctx.url);
  const { app, returnUri } = await resolveLoginAppForRequest(request);
  const accounts: PickerAccount[] = await Promise.all(
    getPickerAccounts(ctx.state).map(async (account) => ({
      ...account,
      href: await pickerSelectionPath(request, account.did),
    })),
  );
  const search = ctx.url.searchParams;
  const notice = pickerNotice(search.get("login_error"));
  return await renderLoginPage(
    <AccountPicker
      app={loginAppView(app, returnUri)}
      path={loginRequestToPath(request)}
      cancelHref={pickerCancelHref(app.clientId, request, returnUri)}
      accounts={accounts}
      notice={notice}
      entryOpen={search.get("entry") === "manual" || !!notice?.aboutHandle}
      handle={normalizeSignInHandleHint(search.get("handle"))}
      editing={search.get("edit") === "1"}
      available={isOAuthConfigured()}
    />,
  );
}

function redirect(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location, "cache-control": "no-store" },
  });
}

function pickerRedirect(request: LoginRequest, error: string): Response {
  return redirect(
    `${loginRequestToPath(request)}&${new URLSearchParams({
      login_error: error,
    })}`,
  );
}

function pickerFailure(
  error: unknown,
  url: URL,
): { message: LoginMessage; status: number } {
  if (!(error instanceof LoginRequestError)) {
    console.error(
      `[login] picker request failed: ${
        error instanceof Error ? error.name : typeof error
      }`,
    );
    return { message: unavailableLogin(url), status: 503 };
  }
  const blocked = error.message.toLowerCase().includes("blocked");
  return {
    status: error.status,
    message: blocked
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
