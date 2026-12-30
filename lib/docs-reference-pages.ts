import { loginSdkPath } from "./atmosphere-login-release.ts";
import type { DocsOrigins, DocsPage } from "./platform-docs.ts";

export function referenceDocsPages({ login }: DocsOrigins): DocsPage[] {
  return [
    {
      slug: "reference",
      group: "Reference",
      navTitle: "Reference",
      title: "Login with Atmosphere reference",
      description:
        "Every address, function, attribute and event, for looking things up.",
      sections: [
        {
          id: "addresses",
          title: "Addresses",
          intro: `Login with Atmosphere lives at \`${login}\`.`,
          blocks: [
            {
              type: "table",
              columns: ["Address", "What it is"],
              rows: [
                [
                  "`/login/select`",
                  "The account picker. [What to send, and what comes back](/docs/verify-token).",
                ],
                ["`/oauth/jwks.json`", "The public keys for checking answers."],
                ["`/atmosphere-login.js`", "The button’s script."],
                ["`/atmosphere-login-server.js`", "The server helper."],
                [
                  `\`${loginSdkPath("atmosphere-login.js")}\` and \`${
                    loginSdkPath("atmosphere-login-server.js")
                  }\``,
                  "The same two files in a version that never changes.",
                ],
              ],
            },
          ],
        },
        {
          id: "server",
          title: "Server helper",
          intro:
            "`atmosphere-login-server.js` is one ES module with nothing to install. It runs on Node 20 or later, Deno, Bun and edge runtimes.",
          blocks: [
            {
              type: "table",
              columns: ["`createAtmosphereLogin(options)`", "What it is"],
              rows: [
                ["`clientId`", "Required. Your registered client ID."],
                [
                  "`returnUri`",
                  "Required. The registered address where you call `finish()`.",
                ],
                [
                  "`signup`",
                  "`true` if your app can [ask a host for a new account](/docs/create-account) itself. An answer can then be a host instead of an account.",
                ],
                [
                  "`replayStore`",
                  "Needed on more than one server. An object with `consume(id, expiresAtSec)`, which saves the ID and returns `false` if it was already there.",
                ],
                [
                  "`atmosphereOrigin`",
                  "Another Login with Atmosphere deployment, for testing.",
                ],
              ],
            },
            {
              type: "table",
              columns: ["It gives you", "What it does"],
              rows: [
                [
                  "`start()`",
                  "Returns `{ url, cookie, state }`. Redirect to `url`, and set `cookie` on the same response. `start({ create: true })` opens it on Create an Account.",
                ],
                [
                  "`await finish(request)`",
                  "Takes a web `Request`, or a Node one. Returns `{ ok: true, account, signupHost, claims, cookie }` or `{ ok: false, code, error, cancelled, cookie, cause }`. Set `cookie` when there is one. It renews the one from `start()`, so people can go Back from their host and choose another account.",
                ],
                [
                  "`result.account`",
                  "`{ did, handle, pdsUrl }`. `pdsUrl` can be `null`.",
                ],
                [
                  "`result.signupHost`",
                  "The address of the host they chose for a new account, and `result.account` is `null`. It’s the other way round for a login, and always without `signup`.",
                ],
              ],
            },
            {
              type: "code",
              language: "js",
              caption: "If you keep the state yourself",
              code:
                `import { verifyAtmosphereLoginCallback } from "./atmosphere-login-server.js";

const result = await verifyAtmosphereLoginCallback({
  url: request.url,
  expectedClientId: clientId,
  expectedReturnUri: returnUri,
  expectedState, // The one you made for this browser
  replayStore,
});
if (result.ok) startOAuth(result.claims.sub);`,
            },
            {
              type: "paragraph",
              body:
                "It takes `signup: true` as well, and the host is then in `result.claims.signup_host`. [Troubleshooting](/docs/troubleshooting#callback-errors) lists every `result.code`.",
            },
          ],
        },
        {
          id: "browser",
          title: "Button script",
          blocks: [
            {
              type: "table",
              columns: ["Attribute", "What it does"],
              rows: [
                [
                  "`data-atmosphere-login`",
                  "Makes this link or button a Login with Atmosphere button.",
                ],
                [
                  '`data-atmosphere-login="create"`',
                  "The same, for [Create an Account](/docs/create-account).",
                ],
                [
                  "`data-atmosphere-theme`",
                  "`dark` (the default), `light`, `auto` or `none`.",
                ],
                [
                  "`data-client-id`",
                  "Only without a server: your registered client ID.",
                ],
                [
                  "`data-return-uri`",
                  "Only without a server: the exact address people come back to.",
                ],
                [
                  "`data-signup`",
                  "Only without a server: your app can ask a host for a new account itself.",
                ],
                [
                  "`data-state`",
                  "Only without a link: a `state` your server made. Without it, the script makes one.",
                ],
                [
                  "`data-atmosphere-origin`",
                  "Another Login with Atmosphere deployment, for testing. On the script’s own tag, it’s for every button.",
                ],
              ],
            },
            {
              type: "table",
              columns: ["Function", "What it does"],
              rows: [
                [
                  "`AtmosphereLogin.continue(options)`",
                  "Opens the picker from your own code. Takes `clientId` and `returnUri`, and can take `create: true` and `signup: true`.",
                ],
                [
                  "`AtmosphereLogin.buildUrl(options)`",
                  "Makes the picker’s address and its `state`, without going there.",
                ],
                [
                  "`AtmosphereLogin.consumeSelection(options)`",
                  "Reads the answer on your return page, once, then clears it from the address bar. Returns their `did` and `handle`, or `signupHost` for a new account if the button has `data-signup`. It throws if the login didn’t start in this browser. Pass `clientId`, `onCancel` for when they change their mind, `expectedState` if you kept the `state` yourself, or `clearUrl: false` to leave the address alone.",
                ],
                [
                  "`AtmosphereLogin.refresh()`",
                  "Dresses buttons you’ve just added. The script notices new ones by itself, so you rarely need this.",
                ],
              ],
            },
            {
              type: "table",
              columns: ["Event", "When"],
              rows: [
                [
                  "`atmosphere-login:start`",
                  "The browser is on its way to the picker.",
                ],
                [
                  "`atmosphere-login:error`",
                  "The button is missing something. `event.detail.error` says what.",
                ],
              ],
            },
          ],
        },
      ],
    },
    {
      slug: "resources",
      group: "Reference",
      navTitle: "Files and icons",
      title: "Files and icons",
      description:
        "Logos, app icons, example code and the formats hosts publish.",
      sections: [
        {
          id: "brand-assets",
          title: "Logo and login badge",
          blocks: [
            {
              type: "table",
              columns: ["File", "What it is"],
              rows: [
                ["[/union.svg](/union.svg)", "The Atmosphere Account logo."],
                [
                  "[/sign-in-box.svg](/sign-in-box.svg)",
                  "A badge for login pages. For a button that works, use [the script](/docs/add-button).",
                ],
                [
                  "[/atmosphere.json](/atmosphere.json)",
                  "The Atmosphere animation, for Lottie.",
                ],
                [
                  "[/lottie-icons.zip](/lottie-icons.zip)",
                  "The pictures inside that animation.",
                ],
              ],
            },
          ],
        },
        {
          id: "project-icons",
          title: "App icons",
          intro:
            "Checked icons from apps in the Atmosphere, for login screens and showcases.",
          blocks: [{ type: "iconDownloads" }],
        },
        {
          id: "integration-examples",
          title: "Examples",
          blocks: [
            {
              type: "table",
              columns: ["Example", "What it is"],
              rows: [
                [
                  "[Node](/docs/atmosphere-login#quickstart)",
                  "A whole login in one file.",
                ],
                ["[Next.js](/docs/nextjs)", "The same, for the App Router."],
                [
                  "[Python](/docs/verify-token#python)",
                  "The picker’s half, for any framework.",
                ],
                [
                  "[A working app](/examples/atmosphere-login/app)",
                  "Try the whole thing in your browser.",
                ],
                [
                  "[No server](/docs/add-button#javascript)",
                  "The same button, for an app that is only a page.",
                ],
              ],
            },
          ],
        },
        {
          id: "schemas",
          title: "Formats for hosts",
          blocks: [
            {
              type: "table",
              columns: ["Format", "What it is"],
              rows: [
                [
                  "[account.atmosphere.host.profile](https://tangled.org/joebasser.com/atmosphere-account/blob/main/lexicons/account/atmosphere/host/profile.json)",
                  "What people read about a host.",
                ],
                [
                  "[account.atmosphere.host.service](https://tangled.org/joebasser.com/atmosphere-account/blob/main/lexicons/account/atmosphere/host/service.json)",
                  "Where the host and its account page are.",
                ],
                [
                  "[Compatibility file schema](/atmosphere-host-dashboard.schema.json)",
                  "For the [optional badge](/docs/conformance), with [an example](/examples/atmosphere-host-dashboard.example.json).",
                ],
              ],
            },
          ],
        },
      ],
    },
  ];
}
