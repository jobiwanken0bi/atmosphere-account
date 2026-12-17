import { define } from "../../../utils.ts";
import { singleSearchValue } from "../../../lib/oauth-request-input.ts";

const MAX_EXAMPLE_CALLBACK_QUERY_BYTES = 16_384;
import { asset } from "fresh/runtime";
import Nav from "../../../components/Nav.tsx";
import Footer from "../../../components/Footer.tsx";
import AtmosphereHandle from "../../../components/AtmosphereHandle.tsx";
import { buildAccountMenuProps } from "../../../lib/account-menu-props.ts";
import {
  decodeSelectionTokenUnsafe,
  verifyLoginSelectionToken,
  verifyLoginSelectionTokenDetailed,
} from "../../../lib/atmosphere-login.ts";
import {
  buildExampleOAuthStartPath,
  clearExampleLoginStateCookie,
  exampleAtmosphereLoginVerifiedReturnUri,
  exampleSelectionReplayStore,
  isExampleAtmosphereLoginPopupCallback,
  isExampleAtmosphereLoginPopupHandoff,
  readExampleLoginState,
} from "../../../lib/example-atproto-oauth.ts";

interface Check {
  label: string;
  ok: boolean;
  detail: string;
}

interface CallbackProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  token: string | null;
  decoded: unknown;
  verified: Awaited<ReturnType<typeof verifyLoginSelectionToken>>;
  checks: Check[];
  expectedReturnUri: string;
  clientId: string | null;
  state: string | null;
  continueHref: string | null;
}

interface PopupCompletionProps {
  clientId: string;
  handle: string | null;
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
    const verified = token ? await verifyLoginSelectionToken(token) : null;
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
    const isPopup = isExampleAtmosphereLoginPopupCallback(ctx.url);
    const isPopupHandoff = isExampleAtmosphereLoginPopupHandoff(ctx.url);
    if (token && allPassed && verified && expectedState && !inspect) {
      if (isPopup && !isPopupHandoff) {
        return clearExampleStateResponse(
          await ctx.render(
            <PopupCompletionPage
              clientId={clientId ?? verified.aud}
              handle={verified.handle}
            />,
          ),
          expectedState,
        );
      }
      const consumed = await verifyLoginSelectionTokenDetailed(token, {
        expectedAudience: clientId ?? undefined,
        expectedState,
        expectedReturnUri,
        replayStore: exampleSelectionReplayStore,
      });
      if (!consumed.ok) {
        return clearExampleStateResponse(
          await ctx.render(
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
          ),
          expectedState,
        );
      }
      return clearExampleStateResponse(
        new Response(null, {
          status: 303,
          headers: {
            location: buildExampleOAuthStartPath({
              handle: consumed.claims.handle,
              did: consumed.claims.sub,
            }),
          },
        }),
        expectedState,
      );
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
  const handle = verified?.handle ?? readString(decoded, "handle");
  const did = verified?.sub ?? readString(decoded, "sub");
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} disableScrollEffects />
        <main id="main-content" class="page page-screen">
          <div class="screen acct-developer">
            <div class="screen-bar">
              <a href="/examples/atmosphere-login/app" class="back">
                Example
              </a>
              <span class="screen-title" aria-hidden="true">Callback</span>
            </div>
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
                      class={allPassed
                        ? "notice notice-good"
                        : "notice notice-bad"}
                      role={allPassed ? "status" : "alert"}
                    >
                      {allPassed
                        ? `Everything checks out. Selected account: @${handle}`
                        : "This selection can’t be trusted. The list shows what didn’t match."}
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
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

function PopupCompletionPage(
  { clientId, handle }: PopupCompletionProps,
) {
  return (
    <main
      id="main-content"
      class="page page-screen"
      data-example-popup-callback
      data-client-id={clientId}
    >
      <div class="screen">
        <div class="screen-body">
          <header class="screen-hero">
            <span class="app-icon" aria-hidden="true">
              <img src="/app-icon.svg" alt="" width="80" height="80" />
            </span>
            <h1>Account Selected</h1>
            <p data-example-popup-callback-status>
              Sending{" "}
              {handle ? <AtmosphereHandle handle={handle} /> : "the account"}
              {" "}
              back to the example app.
            </p>
          </header>
        </div>
      </div>
      <script src="/atmosphere-login.js" defer></script>
      <script
        src={asset("/example-atmosphere-login-popup-callback.js")}
        defer
      >
      </script>
    </main>
  );
}

function buildChecks(input: {
  verified: Awaited<ReturnType<typeof verifyLoginSelectionToken>>;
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

function clearExampleStateResponse(
  response: Response,
  state: string,
): Response {
  const cookie = clearExampleLoginStateCookie(state);
  if (cookie) response.headers.append("set-cookie", cookie);
  return response;
}

function callbackHandoffHref(url: URL): string {
  const out = new URL(url);
  out.searchParams.delete("inspect");
  out.searchParams.set("handoff", "1");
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
