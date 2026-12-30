import { define } from "../../../utils.ts";
import { singleSearchValue } from "../../../lib/oauth-request-input.ts";

const MAX_EXAMPLE_CALLBACK_QUERY_BYTES = 16_384;
import SkyScreen from "../../../components/SkyScreen.tsx";
import AtmosphereHandle from "../../../components/AtmosphereHandle.tsx";
import { buildAccountMenuProps } from "../../../lib/account-menu-props.ts";
import {
  decodeSelectionTokenUnsafe,
  verifyLoginSelectionTokenDetailed,
  verifySignupHostToken,
} from "../../../lib/atmosphere-login.ts";
import type {
  AtmosphereSelectionClaims,
  AtmosphereSignupClaims,
} from "../../../lib/atmosphere-login-sdk.ts";
import {
  buildExampleOAuthStartPath,
  EXAMPLE_NOT_SIGNED_IN_PATH,
  exampleAtmosphereLoginVerifiedReturnUri,
  exampleSelectionReplayStore,
  isExampleOAuthConfigured,
  readExampleLoginState,
  startExampleSignup,
} from "../../../lib/example-atproto-oauth.ts";
import { buildOAuthFlowBindingCookie } from "../../../lib/oauth-flow-binding.ts";

/** The account someone chose, or the host for a new one. */
type Claims = AtmosphereSelectionClaims | AtmosphereSignupClaims;

interface Check {
  label: string;
  ok: boolean;
  detail: string;
}

interface CallbackProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  token: string | null;
  decoded: unknown;
  verified: Claims | null;
  checks: Check[];
  expectedReturnUri: string;
  clientId: string | null;
  state: string | null;
  continueHref: string | null;
}

export const handler = define.handlers({
  async GET(ctx) {
    if (ctx.url.search.length > MAX_EXAMPLE_CALLBACK_QUERY_BYTES) {
      return new Response("callback URL is too large", {
        status: 414,
        headers: { "cache-control": "no-store" },
      });
    }
    let token: string | null;
    let clientId: string | null;
    let state: string | null;
    try {
      token = singleSearchValue(ctx.url.searchParams, "selection_token")
        ?.trim() || null;
      clientId = singleSearchValue(ctx.url.searchParams, "client_id")?.trim() ||
        null;
      state = singleSearchValue(ctx.url.searchParams, "state")?.trim() || null;
    } catch {
      return new Response("invalid callback parameters", {
        status: 400,
        headers: { "cache-control": "no-store" },
      });
    }
    const expectedState = state
      ? await readExampleLoginState(ctx.req, state).catch(() => null)
      : null;
    const expectedReturnUri = exampleAtmosphereLoginVerifiedReturnUri(ctx.url);
    const verify = ctx.url.searchParams.has("signup_host")
      ? verifySignupHostToken
      : verifyLoginSelectionTokenDetailed;
    const answer = token ? await verify(token) : null;
    const verified = answer?.ok ? answer.claims : null;
    const decoded = token ? decodeSelectionTokenUnsafe(token) : null;
    const checks = buildChecks({
      verified,
      clientId,
      state,
      expectedState,
      expectedReturnUri,
    });
    const allPassed = checks.length > 0 && checks.every((check) => check.ok);
    const inspect = ctx.url.searchParams.get("inspect") === "1";
    if (token && allPassed && verified && expectedState && !inspect) {
      const consumed = await verify(token, {
        expectedAudience: clientId ?? undefined,
        expectedState,
        expectedReturnUri,
        replayStore: exampleSelectionReplayStore,
      });
      if (!consumed.ok) {
        return await ctx.render(
          <CallbackPage
            account={buildAccountMenuProps(ctx.state)}
            token={token}
            decoded={decoded}
            verified={verified}
            checks={[
              ...checks.filter((check) => check.label !== "Replay key"),
              {
                label: "Replay key",
                ok: false,
                detail: consumed.error === "replayed token"
                  ? "This selection was already used. Restart the picker flow."
                  : consumed.error,
              },
            ]}
            expectedReturnUri={expectedReturnUri}
            clientId={clientId}
            state={state}
            continueHref={null}
          />,
        );
      }
      if ("signup_host" in consumed.claims) {
        return await startSignup(ctx.url.origin, consumed.claims.signup_host);
      }
      return new Response(null, {
        status: 303,
        headers: {
          location: buildExampleOAuthStartPath({
            handle: consumed.claims.handle,
            did: consumed.claims.sub,
          }),
        },
      });
    }
    ctx.state.pageMeta = {
      title: "Login with Atmosphere Reference Callback",
      description:
        "Reference callback for verifying a Login with Atmosphere selection token.",
      canonicalUrl: expectedReturnUri,
    };
    return ctx.render(
      <CallbackPage
        account={buildAccountMenuProps(ctx.state)}
        token={token}
        decoded={decoded}
        verified={verified}
        checks={checks}
        expectedReturnUri={expectedReturnUri}
        clientId={clientId}
        state={state}
        continueHref={token && allPassed ? callbackHandoffHref(ctx.url) : null}
      />,
    );
  },
});

/** Nobody has an account yet, so ask the host they chose for one. */
async function startSignup(
  origin: string,
  signupHost: string,
): Promise<Response> {
  if (!isExampleOAuthConfigured(origin)) {
    return new Response("Example OAuth is not configured on this deployment.", {
      status: 503,
    });
  }
  const headers = new Headers({ "cache-control": "no-store" });
  try {
    const { redirectUrl, state, browserBinding } = await startExampleSignup(
      origin,
      signupHost,
    );
    headers.set("location", redirectUrl);
    headers.append(
      "set-cookie",
      buildOAuthFlowBindingCookie(state, browserBinding, { signup: true }),
    );
  } catch {
    // OAuth errors can retain private client-key material in their causes.
    console.warn("[example-oauth] signup failed to start");
    headers.set("location", EXAMPLE_NOT_SIGNED_IN_PATH);
  }
  return new Response(null, { status: 303, headers });
}

function CallbackPage(props: CallbackProps) {
  const {
    account,
    token,
    decoded,
    verified,
    checks,
    expectedReturnUri,
    clientId,
    state,
    continueHref,
  } = props;
  const allPassed = checks.length > 0 && checks.every((check) => check.ok);
  const handle = readString(verified, "handle");
  const did = readString(verified, "sub");
  const signupHost = readString(verified, "signup_host");
  const hostName = signupHost && new URL(signupHost).hostname;
  return (
    <SkyScreen
      account={account}
      back={{ href: "/examples/atmosphere-login/app", text: "Example" }}
      class="acct-developer"
    >
      <div class="screen-body">
        <header class="screen-hero">
          <h1>{token ? "Selection Received" : "No Selection Yet"}</h1>
          <p>
            {token
              ? "A real app runs these checks on its server, refuses a token it has seen before, then starts its own OAuth."
              : "Open the picker from the example app. It sends you back here with a selection_token, client_id and state."}
          </p>
        </header>

        {token
          ? (
            <>
              <p
                class={allPassed ? "notice notice-good" : "notice notice-bad"}
                role={allPassed ? "status" : "alert"}
              >
                {!allPassed
                  ? "This selection can’t be trusted. The list shows what didn’t match."
                  : hostName
                  ? `Everything checks out. Host for a new account: ${hostName}`
                  : `Everything checks out. Selected account: @${handle}`}
              </p>
              <div class="list">
                {checks.map((check) => (
                  <div
                    class="cell acct-check"
                    data-status={check.ok ? "pass" : "fail"}
                    key={check.label}
                  >
                    <span class="cell-main">
                      <span class="sr-only">
                        {check.ok ? "Pass: " : "Fail: "}
                      </span>
                      {check.label}
                      <small>{check.detail}</small>
                    </span>
                  </div>
                ))}
              </div>
              {hostName && continueHref && (
                <a class="gel gel-block" href={continueHref}>
                  <span class="acct-handle-button">Sign Up at {hostName}</span>
                </a>
              )}
              {allPassed && handle && (
                <a
                  class="gel gel-block"
                  href={continueHref ??
                    buildExampleOAuthStartPath({ handle, did })}
                >
                  <span class="acct-handle-button">
                    Continue as <AtmosphereHandle handle={handle} />
                  </span>
                </a>
              )}
            </>
          )
          : (
            <a
              class="gel gel-block"
              href="/examples/atmosphere-login/app"
            >
              Open the Example App
            </a>
          )}

        <div class="list acct-apart">
          <details class="more acct-choice">
            <summary class="cell">
              <span class="cell-main">Callback Details</span>
            </summary>
            <dl>
              <Fact
                label="Expected Return URL"
                value={expectedReturnUri}
              />
              <Fact label="Client ID" value={clientId ?? "Missing"} />
              <Fact label="State" value={state ?? "Missing"} />
            </dl>
          </details>
          {decoded != null && (
            <details class="more acct-choice">
              <summary class="cell">
                <span class="cell-main">What the Token Says</span>
              </summary>
              <div class="acct-sample">
                <pre><code>{JSON.stringify(decoded, null, 2)}</code></pre>
              </div>
            </details>
          )}
        </div>
      </div>
    </SkyScreen>
  );
}

function buildChecks(input: {
  verified: Claims | null;
  clientId: string | null;
  state: string | null;
  expectedState: string | null;
  expectedReturnUri: string;
}): Check[] {
  const { verified, clientId, state, expectedState, expectedReturnUri } = input;
  if (!verified) {
    return [{
      label: "Signature and expiry",
      ok: false,
      detail:
        "The token could not be verified with this deployment’s Login with Atmosphere JWKS.",
    }];
  }
  return [
    {
      label: "Signature and expiry",
      ok: true,
      detail: "The token signature is valid and the selection is active.",
    },
    {
      label: "Audience",
      ok: Boolean(clientId && verified.aud === clientId),
      detail: `Expected ${
        clientId ?? "missing client_id"
      }, token has ${verified.aud}.`,
    },
    {
      label: "State",
      ok: Boolean(
        expectedState && state === expectedState &&
          verified.state === expectedState,
      ),
      detail: `Expected ${
        expectedState ?? "state retained by this app"
      }, token has ${verified.state}.`,
    },
    {
      label: "Return URI",
      ok: verified.return_uri === expectedReturnUri,
      detail:
        `Expected ${expectedReturnUri}, token has ${verified.return_uri}.`,
    },
    {
      label: "Replay key",
      ok: Boolean(verified.jti),
      detail: `Store ${verified.jti} until ${
        new Date(verified.exp * 1000).toISOString()
      }. This reference app consumes it before starting app OAuth.`,
    },
  ];
}

function callbackHandoffHref(url: URL): string {
  const out = new URL(url);
  out.searchParams.delete("inspect");
  return `${out.pathname}${out.search}`;
}

function readString(value: unknown, key: string): string | null {
  return value && typeof value === "object" &&
      typeof (value as Record<string, unknown>)[key] === "string"
    ? String((value as Record<string, unknown>)[key])
    : null;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div class="cell">
      <dt class="cell-main">{label}</dt>
      <dd class="cell-value acct-code">{value}</dd>
    </div>
  );
}
