/** Take a saved account off this browser. It doesn't log anyone out: the picker
 * lives at another address and can't see who is logged in to this one. */
import { define } from "../../utils.ts";
import { proxyAppviewApiResponse } from "../../lib/appview-client.ts";
import {
  readRememberedAccountsFromHeader,
  removeRememberedAccountCookies,
} from "../../lib/remembered-accounts.ts";
import {
  readFormDataRequestWithLimit,
  rejectLargeRequest,
  RequestBodyTooLargeError,
} from "../../lib/security.ts";
import {
  InvalidOAuthRequestInputError,
  optionalSafeRelativePath,
  singleFormString,
} from "../../lib/oauth-request-input.ts";

const MAX_FORGET_BODY_BYTES = 8_192;

export async function readForgetInput(
  req: Request,
): Promise<{ did: string | null; next: string }> {
  const form = await readFormDataRequestWithLimit(
    req,
    MAX_FORGET_BODY_BYTES,
  );
  if (!form) throw new InvalidOAuthRequestInputError();
  return {
    did: singleFormString(form, "did")?.trim() || null,
    next: optionalSafeRelativePath(singleFormString(form, "next")) ??
      "/account",
  };
}

async function handle(ctx: { req: Request }): Promise<Response> {
  const url = new URL(ctx.req.url);
  const proxied = await proxyAppviewApiResponse(url, ctx.req).catch(() =>
    appviewUnavailable()
  );
  if (proxied) return proxied;

  const large = rejectLargeRequest(ctx.req, MAX_FORGET_BODY_BYTES);
  if (large) return large;
  let did: string | null;
  let next: string;
  try {
    ({ did, next } = await readForgetInput(ctx.req));
  } catch (error) {
    return new Response(
      error instanceof RequestBodyTooLargeError
        ? "request body too large"
        : "invalid request",
      { status: error instanceof RequestBodyTooLargeError ? 413 : 400 },
    );
  }
  if (!did) return new Response("missing did", { status: 400 });

  const remembered = await readRememberedAccountsFromHeader(
    ctx.req.headers.get("cookie"),
  );
  if (!remembered.some((account) => account.did === did)) {
    return new Response("account not saved in this browser", {
      status: 403,
      headers: { "cache-control": "no-store" },
    });
  }

  const headers = new Headers({ location: next, "cache-control": "no-store" });
  for (const cookie of await removeRememberedAccountCookies(remembered, did)) {
    headers.append("set-cookie", cookie);
  }
  return new Response(null, { status: 303, headers });
}

export const handler = define.handlers({ POST: handle });

function appviewUnavailable(): Response {
  console.error("[appview] OAuth forget operation unavailable");
  return new Response("Removing this account is temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}
