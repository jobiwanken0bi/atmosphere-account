/**
 * OAuth redirect target. Exchanges the authorization code for tokens and saves
 * the account in this browser, so the login picker can offer it.
 *
 * People who came to run something are then logged in. People choosing an
 * account for an app, or creating one to use in apps, aren't.
 */
import { define } from "../../utils.ts";
import {
  EXPIRED_LOGIN,
  loginMessageResponse,
  unavailableLogin,
} from "../../components/login/LoginPage.tsx";
import { proxyAppviewApiResponse } from "../../lib/appview-client.ts";
import {
  type CallbackResult,
  type CancelledOAuthFlow,
  cancelOAuthFlow,
  completeCallback,
  isOAuthConfigured,
  type SignInIntent,
} from "../../lib/oauth.ts";
import { oauthClientConfigForRequest } from "../../lib/atmosphere-origins.ts";
import {
  buildSessionCookie,
  createSession,
  destroySession,
} from "../../lib/session.ts";
import { getBskyProfile } from "../../lib/pds.ts";
import {
  addRememberedAccountCookies,
  readRememberedAccountsFromHeader,
} from "../../lib/remembered-accounts.ts";
import {
  type AccountType,
  getAppUser,
  getEffectiveAccountType,
  setAppUserType,
  updateAppUserProfile,
} from "../../lib/account-types.ts";
import { observeAccountHost } from "../../lib/account-hosts.ts";
import { microblogAccountIdentity } from "../../lib/microblog-account-identity.ts";
import { isSafeRelativePath } from "../../lib/security.ts";
import { logsInHere } from "../../lib/welcome.ts";
import { readLoginRequest } from "../../lib/atmosphere-login.ts";
import { createLoginSelectionIntent } from "../../lib/login-selection-intent.ts";
import {
  isAccountCreationAction,
  isOAuthActionCapabilityRequest,
  type OAuthAction,
  oauthCreateAccountUrl,
} from "../../lib/oauth-action.ts";
import type { OAuthCapability } from "../../lib/oauth-scopes.ts";
import {
  InvalidOAuthRequestInputError,
  singleSearchValue,
} from "../../lib/oauth-request-input.ts";
import {
  clearOAuthFlowBindingCookie,
  readOAuthFlowBindingCookie,
} from "../../lib/oauth-flow-binding.ts";
import { normalizeSignInHandleHint } from "../../lib/signin-handle.ts";
import { logOAuthFailure } from "../../lib/oauth-failure.ts";

const MAX_OAUTH_CALLBACK_QUERY_BYTES = 16_384;

interface OAuthRetryContext {
  next: string;
  permission: "denied" | "failed" | "partial" | "concurrent";
  capabilities: readonly OAuthCapability[];
  intent?: SignInIntent;
  mode?: "create";
  chooseAnotherAccount?: boolean;
  action?: OAuthAction;
  targetName?: string;
  handle?: string;
}

export function oauthRetryLocation(context: OAuthRetryContext): string {
  const retry = new URLSearchParams({
    next: context.next,
    permission: context.permission,
  });
  if (context.mode) retry.set("mode", context.mode);
  if (context.chooseAnotherAccount) retry.set("choose", "another");
  const handle = normalizeSignInHandleHint(context.handle ?? null);
  if (handle) retry.set("handle", handle);
  if (context.intent) retry.set("intent", context.intent);
  if (context.action) retry.set("action", context.action);
  if (context.targetName) retry.set("name", context.targetName);
  for (const capability of context.capabilities) {
    retry.append("capability", capability);
  }
  return `/signin?${retry.toString()}`;
}

export function oauthErrorPermission(error: string): "denied" | "failed" {
  return error === "access_denied" || error === "user_cancelled"
    ? "denied"
    : "failed";
}

export function oauthCompletedFailureLocation(
  result:
    & Pick<
      CallbackResult,
      | "returnTo"
      | "continuation"
      | "capabilities"
      | "intent"
      | "mode"
      | "chooseAnotherAccount"
      | "action"
      | "targetName"
    >
    & { handle?: string },
): string {
  const returnTo = result.returnTo && isSafeRelativePath(result.returnTo)
    ? result.returnTo
    : "/account";
  if (result.continuation === "login_selection") return returnTo;
  return oauthRetryLocation({
    next: returnTo,
    permission: "failed",
    capabilities: result.capabilities ?? ["identity"],
    intent: result.intent,
    chooseAnotherAccount: true,
    action: result.action,
    targetName: result.targetName,
    handle: result.handle,
  });
}

export function readOAuthCallbackParameters(url: URL): {
  state: string | null;
  code: string | null;
  iss: string | null;
  error: string | null;
} {
  if (url.search.length > MAX_OAUTH_CALLBACK_QUERY_BYTES) {
    throw new InvalidOAuthRequestInputError();
  }
  const state = singleSearchValue(url.searchParams, "state");
  const code = singleSearchValue(url.searchParams, "code");
  const iss = singleSearchValue(url.searchParams, "iss");
  const error = singleSearchValue(url.searchParams, "error");
  if (error !== null && code !== null) {
    throw new InvalidOAuthRequestInputError();
  }
  return { state, code, iss, error };
}

export const handler = define.handlers({
  async GET(ctx) {
    const proxied = await proxyAppviewApiResponse(ctx.url, ctx.req).catch(
      () => appviewUnavailable(),
    );
    if (proxied) return proxied;

    const oauth = oauthClientConfigForRequest(ctx.url, ctx.req.headers);
    if (
      !isOAuthConfigured({
        clientId: oauth.clientId,
        redirectUri: oauth.redirectUri,
      })
    ) {
      return await loginMessageResponse(unavailableLogin(ctx.url), 503);
    }
    let callback;
    try {
      callback = readOAuthCallbackParameters(ctx.url);
    } catch {
      return await loginMessageResponse(EXPIRED_LOGIN, 400);
    }
    const { state, code, iss, error } = callback;
    if (!state) {
      return await loginMessageResponse(EXPIRED_LOGIN, 400);
    }
    const browserBinding = readOAuthFlowBindingCookie(ctx.req, state);
    if (!browserBinding) {
      return await loginMessageResponse({
        title: EXPIRED_LOGIN.title,
        message: "It may already be finished, or have opened in a different " +
          "browser from the one it started in. Go back to the app and log in " +
          "again.",
      }, 400);
    }
    if (error) {
      const cancelled = await cancelOAuthFlow(
        state,
        { clientId: oauth.clientId, redirectUri: oauth.redirectUri },
        browserBinding,
      ).catch(() => null);
      if (cancelled) {
        const permission = oauthErrorPermission(error);
        const location = permission === "denied"
          ? oauthCancellationRedirect(cancelled)
          : oauthFailureRedirect(cancelled);
        return withClearedOAuthFlowBinding(
          new Response(null, {
            status: 303,
            headers: { location, "cache-control": "no-store" },
          }),
          state,
        );
      }
      return withClearedOAuthFlowBinding(
        new Response(null, {
          status: 303,
          headers: {
            location: oauthRetryLocation({
              next: "/account",
              permission: oauthErrorPermission(error),
              capabilities: ["identity"],
              action: "account",
            }),
            "cache-control": "no-store",
          },
        }),
        state,
      );
    }
    if (!code || !iss) {
      return withClearedOAuthFlowBinding(
        await loginMessageResponse(EXPIRED_LOGIN, 400),
        state,
      );
    }
    let completedResult: Awaited<ReturnType<typeof completeCallback>> | null =
      null;
    try {
      const result = await completeCallback(
        { state, code, iss },
        { clientId: oauth.clientId, redirectUri: oauth.redirectUri },
        browserBinding,
      );
      completedResult = result;
      return await finishCallback(result, ctx.req, state);
    } catch (failure) {
      logOAuthFailure(completedResult ? "finish" : "callback", failure, {
        forApp: completedResult?.continuation === "login_selection",
      });
      if (completedResult) {
        return withClearedOAuthFlowBinding(
          new Response(null, {
            status: 303,
            headers: {
              location: oauthCompletedFailureLocation(completedResult),
              "cache-control": "no-store",
            },
          }),
          state,
        );
      }
      const failed = await cancelOAuthFlow(
        state,
        { clientId: oauth.clientId, redirectUri: oauth.redirectUri },
        browserBinding,
      ).catch(() => null);
      return withClearedOAuthFlowBinding(
        new Response(null, {
          status: 303,
          headers: {
            location: failed
              ? oauthFailureRedirect(failed)
              : oauthRetryLocation({
                next: "/account",
                permission: "failed",
                capabilities: ["identity"],
                action: "account",
              }),
            "cache-control": "no-store",
          },
        }),
        state,
      );
    }
  },
});

/** What finishing touches. Tests hand in their own. */
const LIVE = {
  observeAccountHost,
  getBskyProfile,
  getAppUser,
  getEffectiveAccountType,
  setAppUserType,
  updateAppUserProfile,
  createLoginSelectionIntent,
  createSession,
  destroySession,
};

const EXTRAS_TIMEOUT_MS = 2_500;

/** What it came to, or null if it failed or took too long. */
async function withinReason<T>(work: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), EXTRAS_TIMEOUT_MS);
  });
  try {
    return await Promise.race([work.catch(() => null), tooLong]);
  } finally {
    clearTimeout(timer);
  }
}

/** The host has vouched for someone. Save the account in their browser, log
 * them in if that's what they came for, and send them on. */
export async function finishCallback(
  result: CallbackResult,
  req: Request,
  state: string,
  via: typeof LIVE = LIVE,
): Promise<Response> {
  // First, so logging out on another device can't take the permission the host
  // has just given this one.
  const staysLoggedIn = logsInHere(result);
  const session = staysLoggedIn
    ? await via.createSession({ did: result.did, handle: result.handle })
    : null;
  // Nice to have, so a slow host doesn't hold anyone up for them.
  const [bskyProfile] = await Promise.all([
    withinReason(via.getBskyProfile(result.pdsUrl, result.did)),
    withinReason(via.observeAccountHost(result.pdsUrl)),
  ]);
  const identityProfile = microblogAccountIdentity(bskyProfile);
  const remembered = await readRememberedAccountsFromHeader(
    req.headers.get("cookie"),
  );
  const headers = new Headers({ "cache-control": "no-store" });
  for (
    const cookie of await addRememberedAccountCookies(remembered, {
      did: result.did,
      handle: result.handle,
      pdsUrl: result.pdsUrl,
      avatarCid: identityProfile.avatarCid,
    })
  ) headers.append("set-cookie", cookie);
  const clearBinding = clearOAuthFlowBindingCookie(state);
  if (clearBinding) headers.append("set-cookie", clearBinding);

  let accountType: AccountType | null = null;
  if (staysLoggedIn) {
    /**
     * People who run an app are marked as a project the first time they
     * log in with that purpose. After that their type never changes here.
     */
    const existingAppUser = await via.getAppUser(result.did).catch(() => null);
    accountType = existingAppUser?.accountType ??
      await via.getEffectiveAccountType(result.did).catch(() => null) ??
      (result.intent === "project" ? "project" : "user");
    if (!existingAppUser) {
      await via.setAppUserType({
        did: result.did,
        handle: result.handle,
        displayName: identityProfile.displayName,
        bio: identityProfile.bio,
        avatarCid: identityProfile.avatarCid,
        avatarMime: identityProfile.avatarMime,
        accountType,
      }).catch(() => {});
    } else {
      await via.updateAppUserProfile({
        did: result.did,
        handle: result.handle,
        ...identityProfile,
      }).catch(() => {});
    }
  }
  const returnTo = isSafeRelativePath(result.returnTo) ? result.returnTo : null;
  const defaultLanding = accountType === "project"
    ? "/account/developer/apps"
    : "/account";
  let destination = returnTo ?? defaultLanding;
  if (result.continuation === "login_selection" && returnTo) {
    try {
      const requestUrl = new URL(returnTo, "https://atmosphere.invalid");
      const request = readLoginRequest(requestUrl);
      const selection = await via.createLoginSelectionIntent(
        request,
        result.did,
      );
      destination = `/login/select?selection=${encodeURIComponent(selection)}`;
    } catch {
      // Preserve the picker request if its one-click continuation expired.
    }
  }
  if (!result.authorizationSufficient || result.scopeConflict) {
    destination = oauthRetryLocation({
      next: destination,
      handle: result.handle,
      permission: result.scopeConflict ? "concurrent" : "partial",
      capabilities: result.capabilities ?? ["identity"],
      intent: result.intent,
      chooseAnotherAccount: result.chooseAnotherAccount,
      action: result.action,
      targetName: result.targetName,
    });
  }
  headers.set("location", destination);
  if (session) {
    // Deliver the new login only after the old one has been durably removed.
    await via.destroySession(req);
    headers.append("set-cookie", buildSessionCookie(session));
  }
  return new Response(null, { status: 303, headers });
}

export function oauthCancellationRedirect(
  cancelled: CancelledOAuthFlow,
): string {
  const rawReturnTo = cancelled.returnTo;
  const returnTo = rawReturnTo && isSafeRelativePath(rawReturnTo)
    ? rawReturnTo
    : "/account";
  const capabilities = cancelled.capabilities ?? ["identity"];
  const action = cancelled.action ?? "account";

  if (
    cancelled.prompt === "create" && isAccountCreationAction(action) &&
    isOAuthActionCapabilityRequest(action, capabilities)
  ) {
    return oauthCreateAccountUrl({
      next: returnTo,
      intent: cancelled.intent,
      capabilities,
      action,
      name: cancelled.targetName,
      error: "authorization_cancelled",
    });
  }

  if (cancelled.continuation === "login_selection") {
    return appendSafeRelativeQuery(
      returnTo,
      "login_error",
      "authorization_cancelled",
    );
  }

  const retry = new URLSearchParams({
    next: returnTo,
    permission: "denied",
  });
  if (cancelled.chooseAnotherAccount) retry.set("choose", "another");
  for (const capability of capabilities) {
    retry.append("capability", capability);
  }
  retry.set("action", action);
  if (cancelled.intent) retry.set("intent", cancelled.intent);
  if (cancelled.targetName) retry.set("name", cancelled.targetName);
  const handle = normalizeSignInHandleHint(cancelled.handle ?? null);
  if (handle) retry.set("handle", handle);
  return `/signin?${retry}`;
}

function oauthFailureRedirect(failed: CancelledOAuthFlow): string {
  const returnTo = failed.returnTo && isSafeRelativePath(failed.returnTo)
    ? failed.returnTo
    : "/account";
  const capabilities = failed.capabilities ?? ["identity"];
  const action = failed.action ?? "account";
  if (
    failed.mode === "create" && isAccountCreationAction(action) &&
    isOAuthActionCapabilityRequest(action, capabilities)
  ) {
    return oauthCreateAccountUrl({
      next: returnTo,
      intent: failed.intent,
      capabilities,
      action,
      name: failed.targetName,
      error: "creation_unavailable",
    });
  }
  if (failed.continuation === "login_selection") {
    return appendSafeRelativeQuery(
      returnTo,
      "login_error",
      "authorization_failed",
    );
  }
  return oauthRetryLocation({
    next: returnTo,
    permission: "failed",
    capabilities,
    intent: failed.intent,
    mode: failed.mode,
    chooseAnotherAccount: failed.chooseAnotherAccount,
    action,
    targetName: failed.targetName,
    handle: failed.handle,
  });
}

function appendSafeRelativeQuery(
  path: string,
  key: string,
  value: string,
): string {
  const url = new URL(path, "https://local.invalid");
  url.searchParams.set(key, value);
  return `${url.pathname}${url.search}${url.hash}`;
}

function withClearedOAuthFlowBinding(
  response: Response,
  state: string | null,
): Response {
  if (!state) return response;
  const cookie = clearOAuthFlowBindingCookie(state);
  if (cookie) response.headers.append("set-cookie", cookie);
  return response;
}

function appviewUnavailable(): Promise<Response> {
  console.error("[appview] OAuth callback proxy failed");
  return loginMessageResponse(unavailableLogin(), 503);
}
