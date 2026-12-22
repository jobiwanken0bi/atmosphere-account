import Nav from "../../../components/Nav.tsx";
import Footer from "../../../components/Footer.tsx";
import AtmosphereHandle from "../../../components/AtmosphereHandle.tsx";
import CopyTextButton from "../../../islands/CopyTextButton.tsx";
import { buildAccountMenuProps } from "../../../lib/account-menu-props.ts";
import { loginPickerOriginForRequest } from "../../../lib/atmosphere-origins.ts";
import {
  loginButtonSnippet,
  loginServerSnippet,
} from "../../../lib/atmosphere-login-snippets.ts";
import {
  type ExampleAppSession,
  exampleAtmosphereLoginCallbackUri,
  exampleAtmosphereLoginClientId,
  exampleAtprotoOAuthCallbackUri,
  exampleAtprotoOAuthClientId,
  readExampleAppSession,
} from "../../../lib/example-atproto-oauth.ts";
import { define } from "../../../utils.ts";

interface ExampleAppProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  clientId: string;
  returnUri: string;
  pickerOrigin: string;
  oauthClientId: string;
  oauthCallbackUri: string;
  exampleSession: ExampleAppSession | null;
}

export const handler = define.handlers({
  async GET(ctx) {
    ctx.state.pageMeta = {
      title: "Login with Atmosphere Example App",
      description: "A working relying-app example for Login with Atmosphere.",
      canonicalUrl: new URL("/examples/atmosphere-login/app", ctx.url.origin)
        .toString(),
    };
    const response = await ctx.render(
      <ExampleApp
        account={buildAccountMenuProps(ctx.state)}
        clientId={exampleAtmosphereLoginClientId(ctx.url.origin)}
        returnUri={exampleAtmosphereLoginCallbackUri(ctx.url.origin)}
        pickerOrigin={loginPickerOriginForRequest(ctx.url)}
        oauthClientId={exampleAtprotoOAuthClientId(ctx.url.origin)}
        oauthCallbackUri={exampleAtprotoOAuthCallbackUri(ctx.url.origin)}
        exampleSession={await readExampleAppSession(ctx.req).catch(() => null)}
      />,
    );
    response.headers.set("cache-control", "no-store");
    return response;
  },
});

function ExampleApp(
  {
    account,
    clientId,
    returnUri,
    pickerOrigin,
    oauthClientId,
    oauthCallbackUri,
    exampleSession,
  }: ExampleAppProps,
) {
  const buttonSnippet = loginButtonSnippet({ atmosphereOrigin: pickerOrigin });
  const serverSnippet = loginServerSnippet({
    clientId,
    returnUri,
    atmosphereOrigin: pickerOrigin,
  });
  const oauthSnippet = `// /examples/atmosphere-login/oauth/start
await startAtprotoOAuth({
  clientId: "${oauthClientId}",
  redirectUri: "${oauthCallbackUri}",
  scope: "atproto",
  loginHint: result.account.did,
});

// /examples/atmosphere-login/oauth/callback
const { did } = await completeAtprotoOAuthCallback(request.url);
return createAppSession(did); // Now they're signed in.`;

  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main id="main-content" class="page page-screen">
          <div class="screen acct-developer">
            <div class="screen-bar">
              <a href="/docs/atmosphere-login" class="back">Docs</a>
              <span class="screen-title" aria-hidden="true">Example App</span>
            </div>
            <div class="screen-body">
              <header class="screen-hero">
                <span class="app-icon" aria-hidden="true">
                  <img
                    src="/app-icon.svg"
                    alt=""
                    width="80"
                    height="80"
                    decoding="async"
                  />
                </span>
                <h1>Login with Atmosphere</h1>
                <p>
                  Reference app: pick an account, check the signed answer, then
                  sign in with your own OAuth.
                </p>
              </header>

              {exampleSession && (
                <div
                  class={exampleSession.oauthMode === "dev_simulated"
                    ? "notice"
                    : "notice notice-good"}
                  role="status"
                  data-example-result
                >
                  <div>
                    <strong>
                      {exampleSession.oauthMode === "dev_simulated"
                        ? "Local dev account selected:"
                        : "Signed in to the example app as"}{" "}
                      <AtmosphereHandle handle={exampleSession.handle} />
                    </strong>
                    <p>
                      {exampleSession.oauthMode === "dev_simulated"
                        ? "This .test account isn’t real, so the app made a pretend session to show you the last step."
                        : "The picker chose the account. This app then signed in by itself, with its own OAuth."}
                    </p>
                  </div>
                </div>
              )}

              <h2 class="list-title">Try It</h2>
              <div class="list">
                <div class="cell acct-desk-row">
                  <span class="cell-main">
                    Your Button
                    <small>Goes to the picker and back.</small>
                  </span>
                  <a
                    href="/examples/atmosphere-login/start"
                    data-atmosphere-login
                    data-atmosphere-origin={pickerOrigin}
                    data-atmosphere-theme="auto"
                  >
                    Login with Atmosphere
                  </a>
                </div>
              </div>

              <h2 class="list-title">What Happens Next</h2>
              <ol class="list">
                <li class="cell">
                  <span class="cell-main">
                    The Answer Is Checked
                    <small>
                      The callback makes sure the token is signed, fresh and
                      meant for this app.
                    </small>
                  </span>
                </li>
                <li class="cell">
                  <span class="cell-main">
                    The App Signs In
                    <small>
                      It starts its own OAuth, with the chosen account as the
                      hint.
                    </small>
                  </span>
                </li>
                <li>
                  <a
                    class="cell cell-go"
                    href="/examples/atmosphere-login/callback?inspect=1"
                  >
                    <span class="cell-main">See the Callback Page</span>
                  </a>
                </li>
                <li>
                  <a
                    class="cell cell-out"
                    href="/examples/atmosphere-login/oauth/client-metadata.json"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span class="cell-main">
                      OAuth Metadata
                      <span class="sr-only">(opens in a new tab)</span>
                    </span>
                  </a>
                </li>
              </ol>

              <h2 class="list-title">The Code</h2>
              <div class="list">
                <Snippet label="The Button" text={buttonSnippet} />
                <Snippet label="Your Server" text={serverSnippet} />
                <Snippet label="Starting Your OAuth" text={oauthSnippet} />
              </div>
            </div>
          </div>
        </main>
        <Footer variant="compact" />
        <script src="/atmosphere-login.js" defer></script>
      </div>
    </div>
  );
}

function Snippet({ label, text }: { label: string; text: string }) {
  return (
    <details class="more acct-choice">
      <summary class="cell">
        <span class="cell-main">{label}</span>
      </summary>
      <div class="acct-sample">
        <CopyTextButton
          text={text}
          ariaLabel={`Copy ${label}`}
          className="gel gel-slate gel-sm"
        />
        <pre><code>{text}</code></pre>
      </div>
    </details>
  );
}
