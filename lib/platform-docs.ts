import {
  browserOnlyButtonSnippet,
  loginButtonSnippet,
  loginServerSnippet,
  pinnedLoginScriptSnippet,
} from "./atmosphere-login-snippets.ts";
import { loginSdkPath } from "./atmosphere-login-release.ts";
import { ATSTORE_URL } from "./app-discovery.ts";
export type DocsBlock =
  | { type: "paragraph"; body: string }
  | { type: "callout"; title: string; body: string; tone?: "blue" | "amber" }
  | { type: "code"; language: string; code: string; caption?: string }
  | { type: "list"; items: string[] }
  | { type: "checklist"; items: string[] }
  | { type: "cards"; items: DocsLinkCard[] }
  | {
    type: "diagram";
    title?: string;
    variant?: "login" | "host" | "neutral";
    items: Array<{ title: string; body: string }>;
  }
  | { type: "steps"; items: Array<{ title: string; body: string }> }
  | {
    type: "table";
    columns: string[];
    rows: string[][];
  }
  | {
    type: "endpoint";
    method: "GET" | "POST";
    path: string;
    body: string;
  }
  | { type: "iconDownloads" }
  | { type: "atmosphereLoginConsole" };

export interface DocsLinkCard {
  title: string;
  body: string;
  href: string;
  label?: string;
}

export interface DocsSection {
  id: string;
  eyebrow?: string;
  title: string;
  intro?: string;
  blocks: DocsBlock[];
}

export interface DocsPage {
  slug: string;
  group: "Start" | "Guides" | "Hosts" | "Reference";
  status?: "Stable" | "Draft" | "Experimental";
  navTitle: string;
  title: string;
  description: string;
  summary: string[];
  primaryCta?: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  nextSteps?: DocsLinkCard[];
  sections: DocsSection[];
}

const LOGIN_EXAMPLE = {
  clientId: "https://app.example.com/oauth/client-metadata.json",
  returnUri: "https://app.example.com/login/callback",
};
const LOGIN_HELPER_URL = "https://login.atmosphereaccount.com" +
  loginSdkPath("atmosphere-login-server.js");

/** Checked against @atproto/oauth-client-node 0.6.1, whose own guide is behind. */
const STAY_LOGGED_IN_CLIENT =
  `import { NodeOAuthClient, TokenRevokedError } from "@atproto/oauth-client-node";
import { JoseKey } from "@atproto/jwk-jose";

export const oauthClient = new NodeOAuthClient({
  clientMetadata, // The JSON above
  keyset: [await JoseKey.fromImportable(process.env.OAUTH_PRIVATE_KEY!, "key-1")],
  stateStore, // Logins that haven’t finished. Clear them after an hour.
  sessionStore, // Tokens, by account. Encrypt them.
  requestLock, // Needed once you run more than one server
  onSessionDeleted(did, cause) {
    // Logging in on a second device replaces the first one’s tokens, and lands
    // here too. That isn’t a reason to log anyone out.
    if (!(cause instanceof TokenRevokedError)) endYourSessions(did);
  },
});

// Refreshes when it needs to, and saves the result.
const session = await oauthClient.restore(did);`;
const STAY_LOGGED_IN_LOG_OUT =
  `// Yours first, so a slow host never keeps anyone logged in.
await endYourSession(request);

if (!(await hasOtherSessions(did))) {
  // Tells the host, and deletes your copy even if the host can’t be reached.
  await oauthClient.revoke(did).catch(reportError);
}`;

export const docsPages: DocsPage[] = [
  {
    slug: "overview",
    group: "Start",
    status: "Stable",
    navTitle: "Overview",
    title: "Atmosphere Account docs",
    description:
      "Build apps with the Login with Atmosphere picker, a host registry, and links to the account pages hosts run.",
    summary: [
      "Use Login with Atmosphere when an app wants a consistent account picker before starting its own AT Protocol OAuth flow.",
      "Use host service records when a PDS host wants its page here to link to its own account page. This site never gets control of anyone's account.",
      "Passwords, devices, OAuth grants, keys, backups, recovery, deletion, and migration are managed by the user's PDS host, not by this site.",
      "Use conformance tools before claiming compatibility in the host directory.",
    ],
    primaryCta: {
      label: "Add Login with Atmosphere",
      href: "/docs/atmosphere-login",
    },
    secondaryCta: { label: "Validate a host", href: "/docs/conformance" },
    nextSteps: [
      {
        title: "Build the first integration",
        body:
          "Start with a minimal button, callback verifier, and AT Protocol OAuth handoff.",
        href: "/docs/get-started",
        label: "Get started",
      },
      {
        title: "Register an app",
        body:
          "Set the identity shown at login, add exact return URIs, and check picker warnings and trust status.",
        href: "/docs/register-app",
        label: "Open guide",
      },
      {
        title: "Route to host account pages",
        body:
          "Publish a host service record with a PDS endpoint and working account page URL so this site can send users to host-owned controls.",
        href: "/docs/host-dashboard",
        label: "Host guide",
      },
    ],
    sections: [
      {
        id: "architecture",
        eyebrow: "Architecture",
        title: "Thin coordination, host-owned account controls",
        intro:
          "This site coordinates UX, discovery, and contracts. The user’s account host remains the authority for account security, account controls, and data custody.",
        blocks: [
          {
            type: "diagram",
            variant: "login",
            title: "Universal sign-in flow",
            items: [
              {
                title: "App button",
                body: "The app sends the user to the hosted picker.",
              },
              {
                title: "Account picker",
                body:
                  "Login with Atmosphere lets the user choose a remembered account.",
              },
              {
                title: "Selection token",
                body: "The app receives a short-lived signed account choice.",
              },
              {
                title: "App OAuth",
                body:
                  "The app starts normal AT Protocol OAuth with the selected account.",
              },
            ],
          },
          {
            type: "steps",
            items: [
              {
                title: "Universal sign-in",
                body:
                  "Apps send users to the hosted picker. Login with Atmosphere returns a signed selection token, then the app starts normal AT Protocol OAuth with the chosen account.",
              },
              {
                title: "App discovery on ATStore",
                body:
                  "Visitors browse apps and reviews on ATStore. Developers set up Login with Atmosphere here.",
              },
              {
                title: "Host account routing",
                body:
                  "PDS hosts publish a service record. The host's page here links to the account page it publishes.",
              },
              {
                title: "Developer ecosystem",
                body:
                  "Docs, examples, validator APIs, CLI checks, and future conformance badges help apps and hosts interoperate without a central token broker.",
              },
            ],
          },
          {
            type: "callout",
            title: "Security boundary",
            body:
              "Login with Atmosphere does not broker app OAuth tokens, revoke PDS grants, manage devices, change passwords, rotate keys, perform account recovery, store backups, delete accounts, or move accounts. Those actions belong to the user’s account host.",
          },
          {
            type: "table",
            columns: ["Surface", "This site does", "PDS host does"],
            rows: [
              [
                "Sign in",
                "Lets the user choose an account and returns a signed selection token.",
                "Issues the app's OAuth grant after the app starts normal AT Protocol OAuth.",
              ],
              [
                "Managing an account",
                "Nothing. This site has no accounts of its own. People log in only to manage a host or set up login for an app.",
                "Manages passwords, devices, OAuth grants, account deletion, recovery, backups, exports, and migration.",
              ],
              [
                "Host directory",
                "Shows reachable, intentionally public provider profiles with signup information, location/style, and optional compatibility signals. Raw observed personal PDSes remain private.",
                "Publishes authoritative host service/profile records and owns the account page destination.",
              ],
              [
                "App discovery",
                "Links directly to ATStore for discovery and reviews.",
                "Controls its own OAuth grants and manages its listing separately.",
              ],
            ],
          },
          {
            type: "cards",
            items: [
              {
                title: "App developers",
                body:
                  "Use Login with Atmosphere for the shared account picker, then own your app OAuth session.",
                href: "/docs/atmosphere-login",
                label: "Read the guide",
              },
              {
                title: "PDS hosts",
                body:
                  "Publish host service records and a working account page URL so people can find their account page from the host's page here.",
                href: "/docs/host-dashboard",
                label: "Read the host guide",
              },
              {
                title: "Production teams",
                body:
                  "Run checks, publish a domain manifest, and request trusted review.",
                href: "/docs/production-checklist",
                label: "Prepare launch",
              },
              {
                title: "App record owners",
                body:
                  "Learn where to manage listings and the identity users see at sign-in.",
                href: "/docs/app-records",
                label: "Read the model",
              },
            ],
          },
        ],
      },
      {
        id: "when-to-use",
        title: "Choose the right integration",
        blocks: [
          {
            type: "table",
            columns: ["You are building", "Use", "Result"],
            rows: [
              [
                "An Atmosphere app",
                "Login with Atmosphere and app discovery",
                "One consistent account picker, followed by your own AT Protocol OAuth session and interoperable app discovery.",
              ],
              [
                "A PDS host",
                "Host service record",
                "The host's page here links people to the account page it publishes.",
              ],
              [
                "A directory or compatibility badge",
                "Conformance validator",
                "Claims are backed by testable manifest behavior instead of manual copy.",
              ],
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "get-started",
    group: "Start",
    status: "Stable",
    navTitle: "Get started",
    title: "Build your first Login with Atmosphere flow",
    description:
      "Add a shared account picker, verify the signed account selection, then start your own AT Protocol OAuth flow.",
    summary: [
      "Use the hosted picker for account selection, not token brokerage.",
      "Verify the selection token before trusting the chosen DID or handle.",
      "Complete AT Protocol OAuth in your app after selection.",
    ],
    primaryCta: {
      label: "Open example app",
      href: "/examples/atmosphere-login/app",
    },
    secondaryCta: {
      label: "Set Up Login",
      href: "/account/developer/apps",
    },
    nextSteps: [
      {
        title: "Add the button",
        body: "Install the browser SDK and launch the hosted picker.",
        href: "/docs/add-button",
        label: "Next",
      },
      {
        title: "Verify the token",
        body:
          "Validate signature, issuer, audience, state, return URI, expiry, and replay.",
        href: "/docs/verify-token",
        label: "Verifier guide",
      },
      {
        title: "Start ATProto OAuth",
        body: "Use the chosen handle or DID as the OAuth login hint.",
        href: "/docs/oauth-handoff",
        label: "OAuth guide",
      },
    ],
    sections: [
      {
        id: "flow",
        eyebrow: "Flow",
        title: "Login with Atmosphere selects, your app authorizes",
        intro:
          "The picker only answers one question: which Atmosphere account does the user want to use? Your app still owns scopes, grants, sessions, refresh behavior, and logout.",
        blocks: [
          {
            type: "diagram",
            variant: "login",
            items: [
              {
                title: "Show the button",
                body: "A link to your own `/login` address.",
              },
              {
                title: "Receive callback",
                body:
                  "Login with Atmosphere returns `selection_token`, `client_id`, `state`, and account hints.",
              },
              {
                title: "Verify selection",
                body:
                  "Check the signed token and reject stale, replayed, or mismatched callbacks.",
              },
              {
                title: "Start OAuth",
                body:
                  "Begin AT Protocol OAuth with the selected handle or DID as `login_hint`.",
              },
            ],
          },
          {
            type: "callout",
            title: "Local development wording",
            body:
              "Developers usually run a local app while integrating. ATProto’s development shortcut uses `http://localhost/` as a special client ID, while local callbacks should use loopback IP return URIs such as `http://127.0.0.1:5173/callback`. Production uses exact HTTPS return URIs.",
          },
        ],
      },
      {
        id: "minimal",
        title: "The whole thing",
        blocks: [
          {
            type: "steps",
            items: [
              {
                title: "Register your app",
                body:
                  "Do this first. A public app that isn’t registered can’t open the picker. Add its client ID and exact return URL in Developer settings. Apps on your own computer can skip this.",
              },
              {
                title: "Save the helper on your server",
                body:
                  "One file with nothing to install. It runs on Node 20 or later, Deno, Bun and edge runtimes.",
              },
              {
                title: "Add two addresses",
                body:
                  "`/login` sends people to the picker. Your return URL checks who they chose.",
              },
              {
                title: "Finish with your own OAuth",
                body:
                  "This part isn’t optional. The picker says which account someone chose, not that it’s theirs.",
              },
            ],
          },
          {
            type: "code",
            language: "sh",
            caption: "Get the helper",
            code: `curl -o atmosphere-login-server.js ${LOGIN_HELPER_URL}`,
          },
          {
            type: "code",
            language: "js",
            caption: "Your server",
            code: loginServerSnippet(LOGIN_EXAMPLE),
          },
          {
            type: "code",
            language: "html",
            caption: "Your page",
            code: loginButtonSnippet(),
          },
          {
            type: "callout",
            tone: "amber",
            title: "Choosing an account isn’t logging in",
            body:
              "Never create a session from the picker’s answer alone. Start your own AT Protocol OAuth with the chosen account, then check that the `sub` it returns is the same DID.",
          },
        ],
      },
      {
        id: "production",
        title: "Move from local dev to production",
        intro:
          "Local URLs are for integration only. Before requesting trust, move every public identity and return URI to HTTPS.",
        blocks: [
          {
            type: "checklist",
            items: [
              "Use a production HTTPS client ID URL.",
              "Use exact HTTPS allowed return URIs for every callback.",
              "Serve a recognizable HTTPS logo.",
              "Publish `/.well-known/atmosphere-login.json` on the app homepage origin.",
              "Run production checks from the app detail page.",
              "Request trusted review only after the picker test passes.",
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "atmosphere-login",
    group: "Guides",
    status: "Stable",
    navTitle: "Login with Atmosphere",
    title: "Add Login with Atmosphere",
    description:
      "Use the hosted picker to let people choose an Atmosphere account, then complete your own AT Protocol OAuth flow with that account.",
    summary: [
      "The picker remembers browser-level Atmosphere accounts.",
      "The app receives a signed `selection_token` with DID, handle, state, audience, and optional PDS URL.",
      "OAuth tokens stay between the app and the user’s account host.",
    ],
    primaryCta: { label: "Set Up Login", href: "/account/developer/apps" },
    secondaryCta: {
      label: "Open example app",
      href: "/examples/atmosphere-login/app",
    },
    nextSteps: [
      {
        title: "Register your app",
        body: "Set app identity, owner, status, and allowed return URIs.",
        href: "/docs/register-app",
        label: "Start here",
      },
      {
        title: "Add the button",
        body: "Install the browser SDK and open the hosted picker.",
        href: "/docs/add-button",
        label: "Build",
      },
      {
        title: "Verify and hand off",
        body:
          "Validate the signed selection token and start app-owned ATProto OAuth.",
        href: "/docs/verify-token",
        label: "Secure",
      },
    ],
    sections: [
      {
        id: "quickstart",
        eyebrow: "Start",
        title: "Add it to your app",
        blocks: [
          {
            type: "steps",
            items: [
              {
                title: "Register your app",
                body:
                  "Do this first. A public app that isn’t registered can’t open the picker. Add its client ID and exact return URL in Developer settings. Apps on your own computer can skip this.",
              },
              {
                title: "Save the helper on your server",
                body:
                  "One file with nothing to install. It runs on Node 20 or later, Deno, Bun and edge runtimes.",
              },
              {
                title: "Add two addresses",
                body:
                  "`/login` sends people to the picker. Your return URL checks who they chose.",
              },
              {
                title: "Finish with your own OAuth",
                body:
                  "This part isn’t optional. The picker says which account someone chose, not that it’s theirs.",
              },
            ],
          },
          {
            type: "code",
            language: "sh",
            caption: "Get the helper",
            code: `curl -o atmosphere-login-server.js ${LOGIN_HELPER_URL}`,
          },
          {
            type: "code",
            language: "js",
            caption: "Your server",
            code: loginServerSnippet(LOGIN_EXAMPLE),
          },
          {
            type: "code",
            language: "html",
            caption: "Your page",
            code: loginButtonSnippet(),
          },
          {
            type: "callout",
            tone: "amber",
            title: "Choosing an account isn’t logging in",
            body:
              "Never create a session from the picker’s answer alone. Start your own AT Protocol OAuth with the chosen account, then check that the `sub` it returns is the same DID.",
          },
        ],
      },
      {
        id: "example-app",
        title: "Start with the working example",
        intro:
          "The reference app goes the whole way round: a button, the picker, a callback that checks the answer, its own AT Protocol OAuth, and a signed-in page at the end.",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/examples/atmosphere-login/app",
            body:
              "Try the real flow, then copy its code. There’s a Next.js version in `examples/nextjs-atmosphere-login` in this site’s repository.",
          },
          {
            type: "steps",
            items: [
              {
                title: "Click Login with Atmosphere",
                body:
                  "The button links to the app’s own `/start` address. The server makes a one-time `state`, keeps it in a cookie, and sends the person to `/login/select`.",
              },
              {
                title: "Choose an account",
                body:
                  "The picker returns `selection_token`, `client_id`, `state`, selected DID, handle, and issuer as query parameters.",
              },
              {
                title: "Verify before doing anything else",
                body:
                  "The callback checks the signature, expiry, issuer, audience, state, return URL and that the token is new, then starts the app’s OAuth.",
              },
              {
                title: "Finish as the app",
                body:
                  "The example app completes AT Protocol OAuth on its own callback and creates its own app session. Login with Atmosphere never receives the app OAuth token.",
              },
            ],
          },
        ],
      },
      {
        id: "complete-oauth-handoff",
        title: "Complete the ATProto OAuth handoff",
        intro:
          "Login with Atmosphere only selects an account. After the selection token passes, your app should begin normal AT Protocol OAuth with the selected handle or DID as the login hint.",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/examples/atmosphere-login/oauth/start",
            body:
              "Starts app-owned AT Protocol OAuth using the selected handle or DID from the verified selection token.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/examples/atmosphere-login/oauth/callback",
            body:
              "Exchanges the authorization code on the example app callback and mints an example-app session. Production apps should store their OAuth session in their own token store.",
          },
          {
            type: "code",
            language: "js",
            caption: "From the picker to your OAuth",
            code: `const result = await atmosphere.finish(request);
if (!result.ok) return backToLogin(result.error);

return startOAuth(result.account.did);`,
          },
          {
            type: "callout",
            tone: "blue",
            title: "One login, one use",
            body:
              "The helper refuses a token it has already seen, but it only remembers inside one process. If you run several servers, which includes most serverless hosting, pass a `replayStore` they all share.",
          },
          {
            type: "callout",
            title: "Keep the token boundary clear",
            body:
              "Do not send AT Protocol OAuth access tokens to Login with Atmosphere. The relying app owns its OAuth session, refresh behavior, scopes, and logout semantics.",
          },
        ],
      },
      {
        id: "account-management-boundary",
        title: "Account management stays with the host",
        intro:
          "Login with Atmosphere gives apps a consistent account picker. It is intentionally not a replacement for the user's PDS account page.",
        blocks: [
          {
            type: "callout",
            title: "Thin architecture",
            body:
              "The picker saves accounts in the person's own browser, where they can remove them with Manage Accounts. This site keeps no record of which apps anyone uses. The user's PDS host manages OAuth grants, connected apps, devices, sessions, passwords, keys, recovery, backups, deletion, and migration.",
          },
          {
            type: "table",
            columns: ["Need", "Where it belongs"],
            rows: [
              [
                "Choose which account to use",
                "Login with Atmosphere picker and signed selection token.",
              ],
              [
                "Grant an app repository access",
                "The app's normal AT Protocol OAuth flow with the user's PDS or entryway.",
              ],
              [
                "Review or revoke all connected apps",
                "The account page the user's host runs. Manage Accounts in the picker links there, for hosts we've checked.",
              ],
              [
                "Manage devices, passwords, recovery, backups, or migration",
                "The user's account host. Its page here links there when the host has published an address, or we've found one that works.",
              ],
            ],
          },
        ],
      },
      {
        id: "test-console",
        title: "Try it locally",
        intro:
          "Make a picker link for the example app or one of yours, copy the code for it, and paste a token to see whether it passes.",
        blocks: [
          { type: "atmosphereLoginConsole" },
          {
            type: "callout",
            tone: "blue",
            title: "Seed the local redirect picker",
            body:
              "Open `/dev/login-picker` during local development to seed four fictional saved accounts with profile portraits and enter the normal same-tab redirect picker. The route and avatar mapping are unavailable in hosted production environments.",
          },
        ],
      },
      {
        id: "add-button",
        title: "Add the button",
        intro:
          "The button is a link to your own `/login` address. The script gives it its look, so logging in still works if the script is slow or blocked.",
        blocks: [
          {
            type: "code",
            language: "html",
            code: loginButtonSnippet(),
          },
          {
            type: "callout",
            title: "Native mobile apps use the system browser",
            body:
              "Open the picker URL with `ASWebAuthenticationSession` on Apple platforms or an Android Custom Tab, then return through an app/universal link. Never use an embedded webview: people can’t see where they’re typing.",
          },
        ],
      },
      {
        id: "register-app",
        title: "Register your app",
        intro:
          "Registering gives the picker a clear app identity and a return URI allow-list tied to your signed-in Atmosphere account.",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/account/developer/apps",
            body:
              "Open Developer settings with the account that represents your app. Create a login identity, then add client IDs and exact return URLs. The picker uses the name, homepage, and logo from that identity. You can set up login without an ATStore listing.",
          },
          {
            type: "steps",
            items: [
              {
                title: "Sign in with the owner account",
                body:
                  "Use the Atmosphere account that represents this app. That account owns the login identity and its developer environments.",
              },
              {
                title: "Use a stable client ID",
                body:
                  "For production, the client ID should be an HTTPS URL controlled by your app, usually your OAuth client metadata URL. If someone else has already registered it, publish your DID as `owner_did` in your domain manifest and register again to take it back.",
              },
              {
                title: "Add exact return URIs",
                body:
                  "Every production callback that receives `selection_token` must be listed exactly. Login with Atmosphere strips URL fragments before matching.",
              },
              {
                title: "Recommend a host you operate (optional)",
                body:
                  "Select a joinable host managed by the same DID. The picker pins it first and labels it as recommended by the app, while keeping every other eligible host available.",
              },
            ],
          },
          {
            type: "callout",
            title: "Preferred hosts are registration data, not request input",
            body:
              "This site verifies the host owner when the environment is saved and again when Login with Atmosphere opens. Apps cannot nominate an arbitrary host in the picker URL, and revoked, transferred, closed, or unconfigured hosts stop being recommended.",
          },
          {
            type: "table",
            columns: ["State", "Picker label", "Meaning"],
            rows: [
              [
                "development",
                "Development app",
                "Local-only development app. Use the ATProto `http://localhost/` client ID shortcut with loopback IP return URIs while building.",
              ],
              [
                "unverified",
                "Unverified app",
                "Self-registered production app. The picker warns users before continuing.",
              ],
              [
                "trusted",
                "Trusted",
                "Site-reviewed app identity with a verified domain manifest and production return URI allow-list.",
              ],
              [
                "blocked",
                "Blocked",
                "This app can’t use the picker. Only this site can lift a block, and deleting or registering again doesn’t.",
              ],
            ],
          },
          {
            type: "callout",
            tone: "blue",
            title: "Trust information stays compact",
            body:
              "Trusted and local development apps show their state in the app card's status pill. Unverified apps receive an expanded warning before account selection, while blocked apps cannot open the picker.",
          },
        ],
      },
      {
        id: "domain-manifest",
        title: "Verify your app domain",
        intro:
          "Before an app can request Trusted status, its homepage origin must publish a small Login with Atmosphere manifest. This proves the registered app identity is controlled by the same domain users see in the picker.",
        blocks: [
          {
            type: "code",
            language: "json",
            caption: "/.well-known/atmosphere-login.json",
            code: `{
  "version": "atmosphere.login.v0.1",
  "apps": [
    {
      "client_id": "https://app.example.com/oauth/client-metadata.json",
      "owner_did": "did:plc:your-developer-account",
      "app_name": "Example App",
      "homepage": "https://app.example.com",
      "logo_uri": "https://app.example.com/icon.png",
      "allowed_return_uris": [
        "https://app.example.com/login/callback"
      ]
    }
  ]
}`,
          },
          {
            type: "list",
            items: [
              "Host this file at the HTTPS origin of your registered homepage.",
              "Use an `apps` array when one domain hosts more than one relying app.",
              "`client_id` and every `allowed_return_uris` entry must match the environment. `app_name`, `homepage`, and `logo_uri` must match the live login identity from which the picker derives its identity.",
              "`owner_did` is the account you register with. It proves the client ID is yours, even if someone else registered it first.",
              "The developer app detail page fetches this file during Run checks and blocks Trusted review until it passes.",
            ],
          },
        ],
      },
      {
        id: "return-uri-rules",
        title: "Allowed return URI rules",
        intro:
          "The return URI is where Login with Atmosphere sends the short-lived account-selection token. Treat it like an OAuth redirect URI: exactness matters.",
        blocks: [
          {
            type: "table",
            columns: ["Case", "Rule"],
            rows: [
              [
                "Registered production apps",
                "The `return_uri` must exactly match one of the registered allowed return URIs, including scheme, host, port, path, and query.",
              ],
              [
                "URL fragments",
                "Fragments are removed before matching and are never used as the delivery location for a selection token.",
              ],
              [
                "HTTPS",
                "Production client IDs, homepages, logos, and return URIs must use HTTPS.",
              ],
              [
                "Local development",
                "In development, the special `http://localhost/` client ID can use loopback IP return URIs such as `http://127.0.0.1:5173/callback` for quick testing.",
              ],
            ],
          },
          {
            type: "callout",
            title: "Avoid broad origins in production",
            body:
              "Registered production apps use exact allowed return URIs. Login with Atmosphere does not accept a whole origin such as `https://app.example.com` as a wildcard for every callback path.",
            tone: "amber",
          },
        ],
      },
      {
        id: "production-checks",
        title: "Production checks",
        intro:
          "Registered apps get a health check panel before they ask users to trust the picker handoff.",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/account/developer/apps/{clientId}",
            body:
              "Developer app detail page with production readiness, picker test URL generation, expected callback shape, and selection token verification.",
          },
          {
            type: "table",
            columns: ["Check", "What this site looks for"],
            rows: [
              [
                "Client ID",
                "Absolute URL, HTTPS in production, or the ATProto `http://localhost/` shortcut in local development.",
              ],
              [
                "Homepage",
                "A valid HTTPS homepage so people can identify the app.",
              ],
              [
                "Logo",
                "A recognizable app mark, preferably served over HTTPS.",
              ],
              [
                "Return URIs",
                "Exact callback URLs; no wildcard origins or fragment delivery.",
              ],
              [
                "Loopback/dev URLs",
                "Any `localhost`, `127.0.0.1`, or `[::1]` URL keeps the app in local-development readiness.",
              ],
              [
                "Domain alignment",
                "Homepage and client ID domains should clearly belong to the same app identity.",
              ],
              [
                "Domain manifest",
                "The app homepage origin serves `/.well-known/atmosphere-login.json` confirming the registered client ID, identity, and return URI allow-list.",
              ],
              [
                "Review status",
                "Whether the app is development, unverified, requested, trusted, or blocked.",
              ],
            ],
          },
          {
            type: "list",
            items: [
              "Local development only means loopback URLs are present.",
              "Needs production fixes means one or more production checks failed.",
              "Ready to request trusted review means production checks pass and the app can be submitted.",
              "Trusted means the app identity and return URI allow-list have been approved.",
              "Blocked means the picker will not continue for this app.",
            ],
          },
        ],
      },
      {
        id: "trusted-review",
        title: "Trusted review requirements",
        intro:
          "Trusted review is about reducing ambiguity in the picker. It is not a security audit of the app's own OAuth implementation.",
        blocks: [
          {
            type: "steps",
            items: [
              {
                title: "Finalize app identity",
                body:
                  "Finalize the production name, homepage, and logo in the login identity, and use a client ID that users will recognize for this environment.",
              },
              {
                title: "Remove local URLs",
                body:
                  "Replace the local client ID shortcut and every local homepage, logo, or return URI with HTTPS production or staging URLs.",
              },
              {
                title: "Run the picker test",
                body:
                  "Generate a test picker URL on the app detail page, complete the handoff, and verify the returned callback URL or token.",
              },
              {
                title: "Publish the domain manifest",
                body:
                  "Host `/.well-known/atmosphere-login.json` on the app homepage origin and make sure Run checks shows Domain manifest as passing.",
              },
              {
                title: "Submit context",
                body:
                  "Explain what the app does, who maintains it, and why the registered domains should be shown as trusted.",
              },
            ],
          },
          {
            type: "callout",
            title: "Trust can reset",
            body:
              "Changing a trusted app's name, homepage, logo, or return URIs returns it to review so the picker does not imply stale trust.",
            tone: "amber",
          },
        ],
      },
      {
        id: "production",
        title: "How to move from local dev to production",
        blocks: [
          {
            type: "steps",
            items: [
              {
                title: "Start with local dev",
                body:
                  "Use the docs console or your local app with the ATProto `http://localhost/` client ID shortcut and a loopback IP return URI while developing.",
              },
              {
                title: "Publish your app identity",
                body:
                  "Publish the app's HTTPS homepage and logo in Developer settings, then use an HTTPS client ID on a domain your app controls.",
              },
              {
                title: "Register production callbacks",
                body:
                  "Add every production selection callback to `/account/developer/apps`. Keep staging and production URLs separate.",
              },
              {
                title: "Publish the domain manifest",
                body:
                  "Serve `/.well-known/atmosphere-login.json` from the homepage origin so Login with Atmosphere can verify the app identity and callback allow-list.",
              },
              {
                title: "Verify before OAuth",
                body:
                  "After the picker returns, verify the signed selection token and then start your own AT Protocol OAuth flow with the selected DID or handle as a hint.",
              },
            ],
          },
          {
            type: "code",
            language: "txt",
            code: `Local:
client_id=http://localhost/?redirect_uri=http%3A%2F%2F127.0.0.1%3A5174%2Flogin%2Fcallback
return_uri=http://127.0.0.1:5174/login/callback

Production:
client_id=https://app.example.com/oauth/client-metadata.json
return_uri=https://app.example.com/login/callback`,
          },
        ],
      },
      {
        id: "verification",
        title: "Verify the selection token",
        intro:
          "The token is an account-selection handoff, not an OAuth credential.",
        blocks: [
          {
            type: "code",
            language: "ts",
            code: `const result = await atmosphere.finish(request);
if (!result.ok) return backToLogin(result.error);

const { did, handle, pdsUrl } = result.account;`,
          },
          {
            type: "table",
            columns: ["Claim", "Meaning", "Required check"],
            rows: [
              [
                "iss",
                "Login with Atmosphere origin",
                "Must match the expected deployment.",
              ],
              [
                "aud",
                "Requesting app client ID",
                "Must equal your `client_id`.",
              ],
              ["sub", "Selected account DID", "Use as the durable account id."],
              [
                "handle",
                "Selected account handle",
                "Good for display and login hint.",
              ],
              [
                "pds_url",
                "Known account host URL",
                "Optional hint; still verify via OAuth.",
              ],
              ["state", "App nonce", "Must match the state you created."],
              [
                "return_uri",
                "Selection callback",
                "Must match the route receiving the token.",
              ],
              [
                "jti",
                "Unique token id",
                "Store until expiry and reject repeat use.",
              ],
            ],
          },
        ],
      },
      {
        id: "oauth-handoff",
        title: "Start ATProto OAuth",
        intro:
          "Once the selection token passes, use the verified account as a login hint for your own AT Protocol OAuth flow.",
        blocks: [
          {
            type: "code",
            language: "ts",
            code: `// With @atproto/oauth-client-node
const url = await oauthClient.authorize(result.account.did, {
  scope: "atproto",
});
return Response.redirect(url);`,
          },
          {
            type: "callout",
            title: "You must do this step",
            body:
              "The picker tells your app which account someone chose, not that it’s theirs. Only sign them in once your own AT Protocol OAuth returns the same DID.",
            tone: "amber",
          },
        ],
      },
      {
        id: "security",
        title: "Security model",
        blocks: [
          {
            type: "callout",
            title: "Do not treat selection as authorization",
            body:
              "The selected DID/handle tells your app which account the user chose. It does not grant repository reads, writes, blobs, preferences, or account-management powers.",
            tone: "amber",
          },
          {
            type: "list",
            items: [
              "Use a fresh `state` value for every picker request.",
              "Verify the JWT signature with `/oauth/jwks.json`.",
              "Require exact `aud`, `iss`, `state`, and `return_uri` matches.",
              "Reject replayed `jti` values until the token expires.",
              "Start your own AT Protocol OAuth flow after selection.",
              "Keep refresh tokens on your server if you have one. The Staying logged in guide covers how long they last and when to revoke them.",
            ],
          },
        ],
      },
      {
        id: "production-checklist",
        title: "Production checklist",
        blocks: [
          {
            type: "list",
            items: [
              "Create a login identity under `/account/developer/apps`, then add a stable HTTPS client ID.",
              "Use exact allowed return URIs for production and staging callbacks.",
              "Publish a recognizable app name, homepage, and HTTPS logo in Developer settings.",
              "Verify `iss`, `aud`, `state`, `return_uri`, expiry, signature, and replay key server-side.",
              "Start your own AT Protocol OAuth flow after selection; do not treat the selection token as an app session.",
              "Request trusted review when the app identity and production callbacks are ready.",
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "register-app",
    group: "Guides",
    status: "Stable",
    navTitle: "Register app",
    title: "Register your app",
    description:
      "Give the picker a clear app identity, an owner account, and an exact return URI allow-list.",
    summary: [
      "One login identity is tied to the Atmosphere account that represents the app.",
      "One or more technical environments beneath that profile hold client IDs and exact return URIs.",
      "Production apps use HTTPS identity and exact allowed return URIs.",
      "Apps may recommend a joinable host managed by the same DID.",
      "Review states control picker copy and trust warnings.",
    ],
    primaryCta: {
      label: "Set Up Login",
      href: "/account/developer/apps",
    },
    secondaryCta: {
      label: "Production checklist",
      href: "/docs/production-checklist",
    },
    nextSteps: [
      {
        title: "Add the button",
        body: "Use the registered client ID and return URI in the browser SDK.",
        href: "/docs/add-button",
        label: "Next",
      },
      {
        title: "App discovery and login",
        body:
          "See which details you manage on ATStore and which appear in the login picker.",
        href: "/docs/app-records",
        label: "Record model",
      },
      {
        title: "Run checks",
        body:
          "Confirm identity, URI, logo, HTTPS, and domain-manifest readiness.",
        href: "/docs/production-checklist",
        label: "Checklist",
      },
    ],
    sections: [
      {
        id: "fields",
        eyebrow: "Profile and environments",
        title: "Where each setting lives",
        blocks: [
          {
            type: "table",
            columns: ["Field", "Purpose", "Production rule"],
            rows: [
              [
                "App name",
                "Primary picker identity users see.",
                "Edit this in Developer settings.",
              ],
              [
                "Client ID",
                "Stable app identifier and selection-token audience.",
                "Use an HTTPS URL you control. Local dev can use the ATProto `http://localhost/` shortcut.",
              ],
              [
                "Logo URL",
                "Visual identity in the picker.",
                "Use a reachable HTTPS image for your login identity.",
              ],
              [
                "Homepage",
                "Human-readable app identity.",
                "Use HTTPS and match the client ID domain.",
              ],
              [
                "Allowed return URIs",
                "Callbacks allowed to receive `selection_token`.",
                "Exact-match production URLs. Loopback IP callbacks are local development only.",
              ],
              [
                "Preferred account host (optional)",
                "Pins a host first in the Create Account chooser and labels it as recommended by the app.",
                "Must be joinable and managed by the app DID. This site re-verifies it when the picker opens.",
              ],
            ],
          },
          {
            type: "callout",
            title: "Client ID versus return URI",
            body:
              "For local ATProto OAuth development, `http://localhost/` is a special virtual client ID. Your local callback is still a return URI, usually `http://127.0.0.1:<port>/...` or `http://[::1]:<port>/...`.",
          },
        ],
      },
      {
        id: "states",
        title: "Registration review states",
        blocks: [
          {
            type: "table",
            columns: ["State", "Picker label", "Behavior"],
            rows: [
              [
                "development",
                "Development app",
                "Local-only app. Good for loopback testing, not production trust.",
              ],
              [
                "unverified",
                "Unverified app",
                "Self-registered app. Picker shows clear warning copy.",
              ],
              [
                "trusted",
                "Trusted",
                "Reviewed app identity and return URI allow-list.",
              ],
              ["blocked", "Unavailable", "Picker cannot continue."],
            ],
          },
        ],
      },
      {
        id: "allowed-return-uris",
        title: "Allowed return URI rules",
        blocks: [
          {
            type: "checklist",
            items: [
              "Production return URIs must be exact matches.",
              "Fragments are stripped and are never used as delivery locations.",
              "A registered origin is not a wildcard for every callback path.",
              "Keep staging, preview, and production callbacks explicit.",
              "Remove loopback URLs before requesting trusted review.",
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "app-records",
    group: "Guides",
    status: "Stable",
    navTitle: "App discovery",
    title: "App discovery on ATStore",
    description: "Use ATStore to find apps. Set up Login with Atmosphere here.",
    summary: [
      "ATStore handles discovery, reviews and favorites.",
      "You can add Login with Atmosphere to an app before listing it anywhere.",
      "Changing a listing on ATStore leaves your login identity, return URLs and trust status unchanged.",
    ],
    primaryCta: { label: "Explore apps on ATStore", href: ATSTORE_URL },
    secondaryCta: {
      label: "Set Up Login",
      href: "/account/developer/apps",
    },
    nextSteps: [{
      title: "Register your app",
      body: "Set up the identity people will see on the account picker.",
      href: "/docs/register-app",
      label: "Registration guide",
    }],
    sections: [{
      id: "sources",
      eyebrow: "App discovery",
      title: "Where to make changes",
      blocks: [{
        type: "table",
        columns: ["Task", "Where to go"],
        rows: [
          ["Find an app or leave a review", "ATStore at atstore.fyi"],
          [
            "Set the app name, homepage or logo shown at sign-in",
            "Developer settings on Atmosphere Account",
          ],
          [
            "Change a client ID or its allowed return URLs",
            "The login environment in Developer settings",
          ],
          [
            "Claim a host or update a host profile",
            "The host directory on Atmosphere Account",
          ],
        ],
      }, {
        type: "paragraph",
        body:
          "Old app links go to the ATStore homepage. We discard the original query and fragment. The former directory APIs return HTTP 410.",
      }],
    }],
  },
  {
    slug: "add-button",
    group: "Guides",
    status: "Stable",
    navTitle: "Add button",
    title: "Add the Login with Atmosphere button",
    description:
      "One link and one small script. The button works before the script loads, and in any app or framework.",
    summary: [
      "The button is a plain link to your own server.",
      "It comes in black and white, and can follow the person’s dark mode.",
      "You can pin an exact version that never changes.",
    ],
    primaryCta: { label: "SDK reference", href: "/docs/sdk-reference" },
    secondaryCta: {
      label: "Example app",
      href: "/examples/atmosphere-login/app",
    },
    nextSteps: [
      {
        title: "Verify the callback",
        body:
          "Do not trust selected account data until the signed token passes.",
        href: "/docs/verify-token",
        label: "Next",
      },
      {
        title: "Troubleshooting",
        body: "Fix state, return URL and local setup problems.",
        href: "/docs/troubleshooting",
        label: "Debug",
      },
    ],
    sections: [
      {
        id: "html",
        eyebrow: "Install",
        title: "Link to your own login address",
        blocks: [
          {
            type: "code",
            language: "html",
            code: loginButtonSnippet(),
          },
          {
            type: "callout",
            title: "Where does the state come from?",
            body:
              "Your server. `/login` calls `atmosphere.start()`, which makes a one-time `state` and a cookie to remember it. `atmosphere.finish()` checks them when the person comes back, so nobody can be sent into an account they didn’t choose.",
          },
        ],
      },
      {
        id: "look",
        title: "Make it fit",
        blocks: [
          {
            type: "table",
            columns: ["Attribute", "What it does"],
            rows: [
              [
                'data-atmosphere-theme="dark"',
                "Black with white text. This is the default.",
              ],
              [
                'data-atmosphere-theme="light"',
                "White with a thin border.",
              ],
              [
                'data-atmosphere-theme="auto"',
                "Black in light mode, white in dark mode.",
              ],
              [
                'data-atmosphere-theme="none"',
                "No styling at all, so you can write your own.",
              ],
            ],
          },
          {
            type: "code",
            language: "css",
            caption: "Match your corners",
            code: `:root {
  --atmosphere-login-radius: 999px;
}`,
          },
        ],
      },
      {
        id: "versions",
        title: "Pin a version",
        intro:
          "`/atmosphere-login.js` always has the latest fixes. If you’d rather decide when it changes, use a numbered version. Those never change, and the browser refuses the file if a single byte is different.",
        blocks: [
          {
            type: "code",
            language: "html",
            code: pinnedLoginScriptSnippet(),
          },
        ],
      },
      {
        id: "javascript",
        title: "Apps without a server",
        intro:
          "Give the button your client ID and return URL instead of a link. The script makes the `state` and keeps it in the browser.",
        blocks: [
          {
            type: "code",
            language: "html",
            code: browserOnlyButtonSnippet(LOGIN_EXAMPLE),
          },
          {
            type: "code",
            language: "js",
            caption: "On your return page",
            code: `const selection = AtmosphereLogin.consumeSelection({
  clientId: "https://app.example.com/oauth/client-metadata.json",
});

// Start your own OAuth in the browser with the account they chose.
if (selection) await oauthClient.signIn(selection.did);`,
          },
          {
            type: "callout",
            tone: "amber",
            title: "Treat it as a suggestion",
            body:
              "A page can’t check the answer the way a server can. That’s fine as long as your own OAuth decides who is signed in.",
          },
        ],
      },
      {
        id: "same-tab",
        title: "It opens in the same tab",
        blocks: [
          {
            type: "callout",
            title: "There’s no popup",
            body:
              'Browsers block popups, turn them into tabs and cut them off from the page that opened them. Going to the picker and back works everywhere. Buttons that still ask for `data-mode="popup"` use the same tab.',
          },
        ],
      },
    ],
  },
  {
    slug: "verify-token",
    group: "Guides",
    status: "Stable",
    navTitle: "Verify token",
    title: "Verify the selection token",
    description:
      "Validate the signed account selection before using the chosen DID, handle, or PDS hint.",
    summary: [
      "Fetch the Login with Atmosphere public JWKS.",
      "Verify signature, type, issuer, audience, state, return URI, expiry, and replay.",
      "Treat the token as account selection, not an OAuth credential.",
    ],
    primaryCta: {
      label: "Open test console",
      href: "/docs/atmosphere-login#test-console",
    },
    secondaryCta: { label: "SDK reference", href: "/docs/sdk-reference" },
    nextSteps: [
      {
        title: "Start ATProto OAuth",
        body: "Use the verified handle or DID as the app OAuth login hint.",
        href: "/docs/oauth-handoff",
        label: "Next",
      },
      {
        title: "Troubleshooting",
        body:
          "Debug state mismatch, replay, expiry, issuer, and return URI failures.",
        href: "/docs/troubleshooting",
        label: "Debug",
      },
    ],
    sections: [
      {
        id: "server-helper",
        eyebrow: "Server",
        title: "Let the helper check it",
        intro:
          "`finish()` fetches the right public key, checks everything in the table below and refuses a token it has already seen.",
        blocks: [
          {
            type: "code",
            language: "js",
            caption: "Your return URL",
            code: `const result = await atmosphere.finish(request);

if (!result.ok) {
  // result.cancelled is true when they changed their mind.
  return backToLogin(result.error);
}

return startOAuth(result.account.did);`,
          },
          {
            type: "callout",
            title: "More than one server?",
            body:
              "By itself the helper only remembers used tokens in one process. Pass a `replayStore` with a `consume(id, expiresAtSec)` function that saves the ID and returns `false` if it was already there. Do both in one step, such as an insert on a unique column.",
          },
          {
            type: "code",
            language: "js",
            caption: "Without the helper’s start()",
            code:
              `import { verifyAtmosphereLoginCallback } from "./atmosphere-login-server.js";

const result = await verifyAtmosphereLoginCallback({
  url: request.url,
  expectedClientId: "https://app.example.com/oauth/client-metadata.json",
  expectedReturnUri: "https://app.example.com/login/callback",
  expectedState, // The one you made for this browser.
  replayStore,
});`,
          },
        ],
      },
      {
        id: "claims",
        title: "Claims to bind",
        blocks: [
          {
            type: "table",
            columns: ["Claim", "Required check"],
            rows: [
              ["iss", "Expected Login with Atmosphere deployment."],
              ["aud", "Your registered `client_id`."],
              ["sub", "Selected DID; use as durable account identity."],
              ["handle", "Display/login hint only; handles can change."],
              ["return_uri", "Exact callback receiving the token."],
              ["state", "Fresh nonce from the initiating request."],
              ["exp / iat", "Short token lifetime and no future-issued token."],
              ["jti", "Reject replay until expiry."],
            ],
          },
          {
            type: "callout",
            title: "It isn’t a login by itself",
            body:
              "The token says which account someone picked in this browser. They may not have entered a password for months, so it isn’t proof that the account is theirs. You must finish your own OAuth before you sign anyone in.",
            tone: "amber",
          },
        ],
      },
    ],
  },
  {
    slug: "oauth-handoff",
    group: "Guides",
    status: "Stable",
    navTitle: "OAuth handoff",
    title: "Complete the ATProto OAuth handoff",
    description:
      "After the Login with Atmosphere selection passes, start your app-owned AT Protocol OAuth flow with the selected account.",
    summary: [
      "Use the selected handle or DID as `login_hint`.",
      "Your app owns authorization scopes, token storage, refresh, and logout.",
      "Verify the OAuth token response `sub` DID according to the AT Protocol OAuth profile.",
    ],
    primaryCta: {
      label: "Example app",
      href: "/examples/atmosphere-login/app",
    },
    secondaryCta: {
      label: "ATProto OAuth spec",
      href: "https://atproto.com/specs/oauth",
    },
    nextSteps: [
      {
        title: "Keep people logged in",
        body:
          "Make logins last, refresh them safely, and let go when someone logs out.",
        href: "/docs/stay-logged-in",
        label: "Next guide",
      },
      {
        title: "API reference",
        body: "Review endpoints, parameters, and helper exports.",
        href: "/docs/reference",
        label: "Reference",
      },
    ],
    sections: [
      {
        id: "handoff",
        eyebrow: "Boundary",
        title: "Login with Atmosphere stops before app OAuth starts",
        blocks: [
          {
            type: "diagram",
            variant: "login",
            items: [
              {
                title: "Verified choice",
                body: "Your app accepts the signed selection token.",
              },
              {
                title: "Login hint",
                body: "Pass the handle or DID into your OAuth client.",
              },
              {
                title: "PDS/entryway",
                body: "The user authorizes your app with their account host.",
              },
              {
                title: "App session",
                body: "Your app stores its own OAuth/session state.",
              },
            ],
          },
          {
            type: "code",
            language: "ts",
            caption: "Start OAuth after selection",
            code: `import { NodeOAuthClient } from "@atproto/oauth-client-node";

// After atmosphere.finish(request) says result.ok:
const url = await oauthClient.authorize(result.account.did, {
  scope: "atproto",
});
return Response.redirect(url);

// Then, on your OAuth callback:
const { session } = await oauthClient.callback(params);
// session.did is who they really are. Sign that account in.`,
          },
        ],
      },
      {
        id: "must-verify",
        title: "ATProto checks still apply",
        blocks: [
          {
            type: "checklist",
            items: [
              "Resolve and bind the selected account DID for the OAuth flow.",
              "Verify the authorization server is authoritative for the account.",
              "Check the token response `sub` matches the expected DID.",
              "Reject token responses that omit the `atproto` scope.",
              "Do not send your app OAuth access or refresh tokens to Login with Atmosphere.",
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "stay-logged-in",
    group: "Guides",
    status: "Stable",
    navTitle: "Staying logged in",
    title: "Keep people logged in",
    description:
      "How long your app stays connected to someone’s account, what makes it last, and how to let go when they log out.",
    summary: [
      "Login with Atmosphere says which account someone picked. How long they stay logged in is between your app and their host.",
      "An app with a server and its own key can stay connected for up to two years. One without has to ask again after two weeks.",
      "When someone logs out, tell their host too, so your app leaves their list of connected apps.",
    ],
    primaryCta: {
      label: "ATProto OAuth spec",
      href: "https://atproto.com/specs/oauth#tokens-and-session-lifetime",
    },
    secondaryCta: { label: "OAuth handoff", href: "/docs/oauth-handoff" },
    nextSteps: [
      {
        title: "Production checklist",
        body:
          "Prepare return URIs, domain manifest, checks, and trusted review.",
        href: "/docs/production-checklist",
        label: "Prepare launch",
      },
      {
        title: "Troubleshooting",
        body: "Work out why a login fails, and what to change.",
        href: "/docs/troubleshooting",
        label: "Fix a problem",
      },
    ],
    sections: [
      {
        id: "how-long",
        title: "How long a login lasts",
        intro:
          "It depends on whether your app can prove who it is. A confidential client signs its requests with a private key kept on a server. A public client, such as an app that runs only in the browser, has nowhere safe to keep one.",
        blocks: [
          {
            type: "table",
            columns: [
              "Your app",
              "What AT Protocol advises",
              "What the standard host software does",
            ],
            rows: [
              [
                "Public client",
                "Two weeks at most.",
                "Ends after two weeks, however often it’s used.",
              ],
              [
                "Confidential client",
                "No limit overall. Each refresh token can last up to 180 days.",
                "Ends after two years, or after three months without a refresh.",
              ],
            ],
          },
          {
            type: "callout",
            title: "Hosts set their own limits",
            body:
              "The last column is what `@atproto/oauth-provider` 0.30 does, checked on 22 December 2026. Other hosts can choose differently, so never promise people a date. When a host says no, send them back through login.",
          },
        ],
      },
      {
        id: "confidential-client",
        title: "Use a confidential client",
        intro:
          "If your app has a server, this is the change that matters most. Publish a public key, and keep its private half on your server.",
        blocks: [
          {
            type: "code",
            language: "json",
            caption: "Your OAuth client metadata",
            code: `{
  "client_id": "https://app.example.com/oauth/client-metadata.json",
  "client_name": "Example App",
  "client_uri": "https://app.example.com",
  "application_type": "web",
  "redirect_uris": ["https://app.example.com/oauth/callback"],
  "grant_types": ["authorization_code", "refresh_token"],
  "response_types": ["code"],
  "scope": "atproto",
  "dpop_bound_access_tokens": true,
  "token_endpoint_auth_method": "private_key_jwt",
  "token_endpoint_auth_signing_alg": "ES256",
  "jwks_uri": "https://app.example.com/oauth/jwks.json"
}`,
          },
          {
            type: "code",
            language: "ts",
            caption: "Set up the client on your server",
            code: STAY_LOGGED_IN_CLIENT,
          },
          {
            type: "list",
            items: [
              "Keep the private key in your server’s secrets, never in code that reaches a browser or phone.",
              "Each login is tied to the key it started with. Take that key out of your published keys and every login made with it ends.",
              "To change keys, publish the new one alongside the old, and remove the old one once its logins have ended. If a key leaks, remove it straight away.",
              "Mobile and browser apps can do this too: let a small server of yours hold the tokens, and give the app an ordinary session with that server.",
            ],
          },
        ],
      },
      {
        id: "refreshing",
        title: "Refresh without logging people out",
        intro:
          "Access tokens are short-lived, so your app swaps a refresh token for a new pair now and then. Most surprise log outs come from getting this wrong.",
        blocks: [
          {
            type: "list",
            items: [
              "A refresh token works once. Save the new one before you use anything else from the reply.",
              "Refresh one at a time for each account. If you run several servers, share a lock between them with `requestLock`.",
              "A timeout or an error from the host’s server isn’t a log out. Keep the tokens and try again later.",
              "`invalid_grant` means the login is over. Delete the tokens and ask the person to log in again.",
            ],
          },
          {
            type: "callout",
            title: "Your own session is separate",
            body:
              "Your cookie decides when someone has to log in to your app again. The host’s tokens decide whether your app can still act for them. If all you need is to know who someone is, your own session is enough: check the `sub`, revoke the tokens, and don’t keep them.",
          },
        ],
      },
      {
        id: "logging-out",
        title: "Tell the host when someone logs out",
        intro:
          "Deleting your copy of the tokens isn’t enough. Until you revoke them, the host still lists your app as connected.",
        blocks: [
          {
            type: "code",
            language: "ts",
            caption: "Your log out route",
            code: STAY_LOGGED_IN_LOG_OUT,
          },
          {
            type: "callout",
            tone: "amber",
            title: "One set of tokens for each account",
            body:
              "`@atproto/oauth-client-node` keeps a single set of tokens per account. Someone logged in to your app on a phone and a laptop shares it, so only revoke when the last of their sessions ends.",
          },
        ],
      },
      {
        id: "removed",
        title: "When someone removes your app",
        intro:
          "People can take your access away at their host whenever they like. Manage Accounts in the picker links to the right page for hosts we’ve checked, and so does the account page here.",
        blocks: [
          {
            type: "paragraph",
            body:
              "You aren’t told when it happens. Your next refresh fails, and `@atproto/oauth-client-node` deletes the tokens and calls `onSessionDeleted`. End your own session for that account there, and show a login button rather than an error.",
          },
        ],
      },
    ],
  },
  {
    slug: "production-checklist",
    group: "Guides",
    status: "Stable",
    navTitle: "Production checklist",
    title: "Prepare Login with Atmosphere for production",
    description:
      "Run the checks needed before users see a trusted, production-ready picker handoff.",
    summary: [
      "Exact HTTPS return URI enforcement for production apps.",
      "Verified app identity with homepage, logo, and domain manifest.",
      "Clear readiness states: local development, needs fixes, ready for review, trusted, or blocked.",
    ],
    primaryCta: {
      label: "Set Up Login",
      href: "/account/developer/apps",
    },
    secondaryCta: { label: "Troubleshooting", href: "/docs/troubleshooting" },
    nextSteps: [
      {
        title: "SDK reference",
        body:
          "Review browser attributes, helper methods, token claims, and errors.",
        href: "/docs/sdk-reference",
        label: "Reference",
      },
      {
        title: "Resources",
        body: "Download icons, badge assets, schemas, and examples.",
        href: "/docs/resources",
        label: "Assets",
      },
    ],
    sections: [
      {
        id: "readiness",
        eyebrow: "Checks",
        title: "Readiness states",
        blocks: [
          {
            type: "table",
            columns: ["State", "Meaning", "Next action"],
            rows: [
              [
                "Local development only",
                "Loopback or localhost URLs are present.",
                "Replace with HTTPS production URLs before review.",
              ],
              [
                "Needs production fixes",
                "One or more required checks failed.",
                "Open the app detail page and run checks.",
              ],
              [
                "Ready to request trusted review",
                "Production checks pass.",
                "Submit review notes.",
              ],
              [
                "Trusted",
                "This site reviewed the app identity.",
                "Keep metadata and return URIs stable.",
              ],
              [
                "Blocked",
                "Picker is unavailable for the app.",
                "Contact support.",
              ],
            ],
          },
        ],
      },
      {
        id: "checklist",
        title: "Production launch checklist",
        blocks: [
          {
            type: "checklist",
            items: [
              "The login identity name matches the product.",
              "Client ID is HTTPS and controlled by the app.",
              "The homepage in Developer settings is HTTPS and reachable.",
              "The logo in Developer settings is HTTPS, reachable, and recognizable.",
              "Every production return URI is listed exactly.",
              "No local development URLs remain in production registration.",
              "Domain manifest matches the login identity and environment return URIs.",
              "Picker test URL completes successfully.",
              "Selection token verification happens server-side.",
              "AT Protocol OAuth starts after selection and is owned by the app.",
              "If the app has a server, its OAuth client signs with `private_key_jwt`, so logins last longer than two weeks.",
              "Logging out revokes the app's access at the person's host.",
            ],
          },
        ],
      },
      {
        id: "manifest",
        title: "Domain manifest",
        blocks: [
          {
            type: "code",
            language: "json",
            caption: "/.well-known/atmosphere-login.json",
            code: `{
  "version": "atmosphere.login.v0.1",
  "apps": [
    {
      "client_id": "https://app.example.com/oauth/client-metadata.json",
      "app_name": "Example App",
      "homepage": "https://app.example.com",
      "logo_uri": "https://app.example.com/icon.png",
      "allowed_return_uris": [
        "https://app.example.com/login/callback"
      ]
    }
  ]
}`,
          },
        ],
      },
    ],
  },
  {
    slug: "troubleshooting",
    group: "Guides",
    status: "Stable",
    navTitle: "Troubleshooting",
    title: "Troubleshoot Login with Atmosphere",
    description:
      "Common picker, callback, local development, and AT Protocol OAuth handoff issues.",
    summary: [
      "Most failures are return URI, state, token verification, or local-dev URL mismatches.",
      "Production apps should never rely on local callback exceptions.",
      "The picker selects an account; app OAuth failures are debugged in the app-owned OAuth flow.",
    ],
    primaryCta: {
      label: "Run test console",
      href: "/docs/atmosphere-login#test-console",
    },
    secondaryCta: {
      label: "Production checks",
      href: "/docs/production-checklist",
    },
    sections: [
      {
        id: "common-errors",
        eyebrow: "Debug",
        title: "Common errors",
        blocks: [
          {
            type: "table",
            columns: ["Symptom", "Likely cause", "Fix"],
            rows: [
              [
                "Invalid return URI",
                "The callback does not exactly match the registered URI.",
                "Copy the generated picker URL from the app detail page and add the exact callback.",
              ],
              [
                "State mismatch",
                "The callback does not match the initiating request.",
                "Use a fresh random state per attempt and bind it to the browser/session.",
              ],
              [
                "Selection token failed verification",
                "Issuer, audience, signature, expiry, return URI, or state mismatch.",
                "Log the verifier error and compare against registered app metadata.",
              ],
              [
                "Replayed token",
                "The same `jti` was already used.",
                "Each token works once, so a refreshed callback page fails. Send the person back to `/login`.",
              ],
              [
                "The app isn’t registered",
                "A public client ID opened the picker before anyone registered it.",
                "Add it in Developer settings first. Only addresses on your own computer work without that.",
              ],
              [
                "Login was not started in this browser",
                "The cookie from `start()` is missing: it expired after 15 minutes, or your `/login` answer didn’t set it.",
                "Send the `cookie` from `start()` on the same response that redirects, and let the person try again.",
              ],
              [
                "No saved accounts shown",
                "The user has not used Login with Atmosphere in this browser.",
                "Show add-account/sign-in in the picker and let the user continue normally.",
              ],
              [
                "OAuth login hint ignored",
                "The PDS/entryway may require its own account selection or identity resolution.",
                "Still verify the final OAuth `sub` DID matches the selected account.",
              ],
            ],
          },
        ],
      },
      {
        id: "localhost",
        title: "Localhost and 127.0.0.1",
        intro:
          "These names show up in different parts of the ATProto OAuth development story.",
        blocks: [
          {
            type: "table",
            columns: ["Value", "Where it belongs", "Why"],
            rows: [
              [
                "http://localhost/",
                "Development `client_id` shortcut",
                "ATProto OAuth defines this virtual client metadata exception so developers do not need to publish metadata while building.",
              ],
              [
                "http://127.0.0.1:<port>/callback",
                "Local return URI / OAuth redirect URI",
                "Loopback IP callbacks avoid ambiguous hostnames and match common OAuth local-app behavior.",
              ],
              [
                "https://app.example.com/callback",
                "Production return URI",
                "Production apps should use exact HTTPS callback URLs.",
              ],
            ],
          },
          {
            type: "callout",
            title: "Developers still need local docs",
            body:
              "Even if an app ultimately runs in production, developers usually test the picker and OAuth callback on a local server first. The docs separate local integration rules from production registration rules.",
          },
        ],
      },
    ],
  },
  {
    slug: "host-dashboard",
    group: "Hosts",
    status: "Stable",
    navTitle: "Host Account Routing",
    title: "Route users to host-owned account pages",
    description:
      "Publish a host service record so your host's page here can link to the account page you run.",
    summary: [
      "Hosts declare their PDS service endpoint in `account.atmosphere.host.service`.",
      "Set `accountManagementUrl` to your account page. Without it, your host's page only links there if we've already found it.",
      "The PDS account page owns devices, OAuth grants, passwords, recovery, backups, and migration.",
      "This site does not implement those account-management tools; it links to the host that does.",
      "Optional manifests are compatibility metadata, not the primary account surface and not a delegation of account authority.",
    ],
    primaryCta: {
      label: "Claim a detected PDS",
      href: "/hosts/claim",
    },
    secondaryCta: {
      label: "Host directory",
      href: "/hosts",
    },
    nextSteps: [
      {
        title: "Review host lexicons",
        body:
          "Use the profile and service records as the source of truth for host pages.",
        href: "/docs/resources#schemas",
        label: "Resources",
      },
      {
        title: "Validate optional metadata",
        body:
          "Run the manifest validator only when claiming optional compatibility metadata.",
        href: "/docs/conformance",
        label: "Validate",
      },
    ],
    sections: [
      {
        id: "boundary",
        eyebrow: "Boundary",
        title: "Hosts remain the account authority",
        intro:
          "This site standardizes discovery and routing. The PDS account page owns grants, devices, passwords, keys, backups, restore, migration, account deletion, and account security.",
        blocks: [
          {
            type: "diagram",
            variant: "host",
            items: [
              {
                title: "Account-page router",
                body:
                  "The host's page here explains the host in plain language and links to its account page.",
              },
              {
                title: "Host service record",
                body:
                  "The host declares its PDS endpoint and the address of its account page.",
              },
              {
                title: "PDS account page",
                body:
                  "The user manages grants, devices, passwords, keys, backups, recovery, deletion, and migration at the host.",
              },
              {
                title: "Optional metadata",
                body:
                  "A manifest can describe support later, but it is not required for routing.",
              },
            ],
          },
          {
            type: "cards",
            items: [
              {
                title: "Build the PDS account page",
                body:
                  "Follow the official AT Protocol account-management guide for the host-owned controls and endpoints behind `/account`.",
                href: "https://atproto.com/guides/account-management",
                label: "Open ATProto guide",
              },
              {
                title: "Check the public route",
                body: "See how hosts and their account pages appear here.",
                href: "/hosts",
                label: "Open host directory",
              },
            ],
          },
        ],
      },
      {
        id: "service-record",
        eyebrow: "Service record",
        title: "Publish the host service",
        blocks: [
          {
            type: "paragraph",
            body:
              "Hosts publish `account.atmosphere.host.service` from the Atmosphere account that represents the host. The `serviceEndpoint` is the canonical PDS origin. Set `accountManagementUrl` to a working account page, usually `/account` on that origin. Never point it at a marketing homepage.",
          },
          {
            type: "code",
            language: "json",
            code: `{
  "host": "host.example",
  "displayName": "Example Host",
  "serviceEndpoint": "https://pds.host.example",
  "accountManagementUrl": "https://pds.host.example/account",
  "signup": {
    "status": "account.atmosphere.host.defs#signupOpen",
    "url": "https://host.example/signup"
  },
  "createdAt": "2026-06-26T00:00:00.000Z"
}`,
          },
          {
            type: "callout",
            title: "Optional manifest",
            body:
              "Hosts may still publish `/.well-known/atmosphere-host-dashboard.json` to describe detailed compatibility. The name is legacy; this site treats it as optional metadata and does not duplicate or operate account controls from it.",
          },
        ],
      },
      {
        id: "profile-record",
        eyebrow: "Profile record",
        title: "Publish the host profile",
        blocks: [
          {
            type: "paragraph",
            body:
              "The host profile is the friendly public card: name, description, avatar or logo, banner, links, contact, and the services it represents. Keep public copy understandable for people choosing where to host their account.",
          },
          {
            type: "code",
            language: "json",
            code: `{
  "name": "Example Host",
  "description": "A friendly account host for builders and small communities.",
  "avatar": {
    "ref": { "$link": "bafk..." },
    "mimeType": "image/png"
  },
  "links": [
    { "uri": "https://host.example", "label": "Website" },
    { "uri": "https://host.example/support", "label": "Support" }
  ],
  "createdAt": "2026-06-26T00:00:00.000Z"
}`,
          },
        ],
      },
      {
        id: "directory",
        title: "Connect a claimed host listing",
        blocks: [
          {
            type: "paragraph",
            body:
              "After a host is claimed in this host directory, the claiming Atmosphere account can open the host’s manage page, save the PDS service endpoint, and optionally validate compatibility metadata.",
          },
          {
            type: "callout",
            title: "Directory policy",
            body:
              "Claiming proves the host account can manage the listing. This site links to the account page only when the host publishes its address; richer compatibility badges still require validated metadata.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/hosts/{host}/manage",
            body:
              "Owner-only page for saving the PDS service endpoint, account page URL, signup/support links, and optional compatibility manifest after the host has been claimed.",
          },
        ],
      },
      {
        id: "capabilities",
        title: "Optional capability metadata",
        blocks: [
          {
            type: "callout",
            title: "Do not mirror PDS controls",
            body:
              "These keys are compatibility metadata for hosts and directories. This site should not render a parallel device, grant, password, backup, recovery, deletion, or migration control panel from them.",
          },
          {
            type: "table",
            columns: ["State", "Meaning"],
            rows: [
              [
                "supported",
                "The host supports a standardized route or module.",
              ],
              [
                "host_owned",
                "The host owns the workflow, but it is not standardized yet.",
              ],
              [
                "planned",
                "Expected later; this site should not show it as available.",
              ],
              ["unknown", "Status is unknown or intentionally undisclosed."],
            ],
          },
          {
            type: "table",
            columns: ["Capability", "Purpose"],
            rows: [
              ["accountOverview", "Profile, handle, DID, and host summary."],
              [
                "connectedApps",
                "OAuth grants and app permissions managed by the host.",
              ],
              ["devices", "Active sessions, devices, and saved sign-in keys."],
              ["password", "Password changes, reset, and auth methods."],
              ["accountDeletion", "Account deactivation and deletion."],
              ["rotationKeys", "Recovery and rotation-key status."],
              ["repoExport", "Signed repository export."],
              ["blobExport", "Media/blob export and coverage checks."],
              ["backupStatus", "Backup health and restore readiness."],
              ["restore", "Host-owned restore workflows."],
              ["migration", "Move readiness and destination-host handoff."],
              ["support", "Help, terms, privacy, and contact routes."],
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "conformance",
    group: "Hosts",
    status: "Stable",
    navTitle: "Conformance",
    title: "Validate host compatibility",
    description:
      "Use the validator before a host claims optional compatibility metadata or asks this site to show support badges.",
    summary: [
      "Validate a published manifest by host or URL.",
      "Validate a local JSON file during development.",
      "Treat warnings as compatibility cleanup and errors as badge blockers.",
      "Passing conformance can unlock directory signals; it does not delegate account-management authority to this site.",
    ],
    primaryCta: {
      label: "Validator API",
      href: "/api/hosts/dashboard/validate?host=host.example",
    },
    secondaryCta: { label: "Host directory", href: "/hosts" },
    sections: [
      {
        id: "cli",
        eyebrow: "CLI",
        title: "Run the local validator",
        blocks: [
          {
            type: "code",
            language: "sh",
            code: `deno task host:conformance host.example
deno task host:conformance host.example --json
deno task host:conformance host.example --write`,
          },
          {
            type: "callout",
            title: "Badge policy",
            body:
              "This site only shows a compatibility badge after the manifest, account route, and PDS health checks pass. Stored results expire after seven days. Public listing is separate: a host must be reachable and intentionally public, with a short grace period for temporarily inactive claimed hosts.",
          },
        ],
      },
      {
        id: "api",
        title: "Use the public validator API",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/api/hosts/dashboard/validate?host=host.example",
            body:
              "Fetches the host’s well-known manifest and validates it against the v0.1 contract.",
          },
          {
            type: "endpoint",
            method: "POST",
            path: "/api/hosts/dashboard/validate?host=host.example",
            body:
              "Validates the JSON request body directly. Useful for local previews, CI, and docs examples.",
          },
          {
            type: "code",
            language: "sh",
            code: `curl -X POST \\
  "https://atmosphereaccount.com/api/hosts/dashboard/validate?host=host.example" \\
  -H "content-type: application/json" \\
  --data-binary @manifest.json`,
          },
        ],
      },
      {
        id: "issues",
        title: "Validation result shape",
        blocks: [
          {
            type: "code",
            language: "json",
            code: `{
  "ok": false,
  "manifest": null,
  "issues": [
    {
      "severity": "error",
      "path": "$.capabilities.connectedApps.state",
      "message": "Capability state must be supported, host_owned, planned, or unknown."
    }
  ]
}`,
          },
        ],
      },
    ],
  },
  {
    slug: "resources",
    group: "Reference",
    status: "Stable",
    navTitle: "Resources",
    title: "Developer resources",
    description:
      "Download the shared assets, examples, schemas, and project icons used by Atmosphere apps and docs.",
    summary: [
      "Use the sign-in badge and logo to make Login with Atmosphere recognizable.",
      "Download the Lottie animation and icon assets for product and docs surfaces.",
      "Use the host lexicons, compatibility schemas and SVG exports. ATStore manages app discovery separately.",
    ],
    primaryCta: {
      label: "Sign-in badge",
      href: "/sign-in-box.svg",
    },
    secondaryCta: {
      label: "Host manifest schema",
      href: "/atmosphere-host-dashboard.schema.json",
    },
    sections: [
      {
        id: "brand-assets",
        eyebrow: "Assets",
        title: "Sign-in and brand assets",
        blocks: [
          {
            type: "paragraph",
            body:
              "These are the lightweight assets from the old developer resources page, now folded into the docs.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/sign-in-box.svg",
            body: "SVG badge for sign-in pages and docs examples.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/union.svg",
            body: "Atmosphere Account logo mark.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/atmosphere-login.js",
            body: "Browser SDK for the Login with Atmosphere button.",
          },
        ],
      },
      {
        id: "motion-assets",
        title: "Motion and icon bundles",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/atmosphere.json",
            body:
              "Original Atmosphere Lottie animation used for shared visual language.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/lottie-icons.zip",
            body: "Image assets embedded inside the Atmosphere animation.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/api/registry/icons.zip",
            body: "ZIP archive of current verified project SVG icons.",
          },
        ],
      },
      {
        id: "integration-examples",
        title: "Login integration examples",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/examples/atmosphere-login/app",
            body:
              "Executable Fresh/Deno reference app covering signed selection verification, app-owned AT Protocol OAuth, and the final app session.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/examples/atmosphere-login-plain.html",
            body:
              "Dependency-free browser button example; the callback still uses the server verifier before OAuth starts.",
          },
          {
            type: "endpoint",
            method: "GET",
            path:
              "https://github.com/jobiwanken0bi/atmosphere-account/tree/main/examples/nextjs-atmosphere-login",
            body: "Next.js App Router button and server Route Handler example.",
          },
        ],
      },
      {
        id: "schemas",
        title: "Schemas and examples",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/atmosphere-host-dashboard.schema.json",
            body:
              "JSON Schema for the optional host compatibility manifest. The file name is legacy; the manifest does not make this site the account-control surface.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/examples/atmosphere-host-dashboard.example.json",
            body:
              "Example manifest for PDS hosts declaring optional compatibility metadata and host-owned account-page links.",
          },
          {
            type: "endpoint",
            method: "GET",
            path:
              "https://lexicon.garden/lexicon/did:plc:2uwoih2htodskvgocarwv5eq/community.lexicon.app.profile/docs",
            body:
              "Community app profile lexicon docs for canonical app identity records.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "https://github.com/ATProtocol-Community/ATStore",
            body:
              "ATStore project source, including listing, review, and favorite record behavior.",
          },
          {
            type: "endpoint",
            method: "GET",
            path:
              "https://tangled.org/joebasser.com/atmosphere-account/blob/main/lexicons/account/atmosphere/host/profile.json",
            body: "Atmosphere host profile lexicon source.",
          },
          {
            type: "endpoint",
            method: "GET",
            path:
              "https://tangled.org/joebasser.com/atmosphere-account/blob/main/lexicons/account/atmosphere/host/service.json",
            body: "Atmosphere host service lexicon source.",
          },
          {
            type: "endpoint",
            method: "GET",
            path:
              "https://tangled.org/joebasser.com/atmosphere-account/blob/main/lexicons/com/atmosphereaccount/registry/profile.json",
            body:
              "Legacy Atmosphere app profile lexicon source. New listings should migrate to shared app records.",
          },
        ],
      },
      {
        id: "project-icons",
        title: "Project SVG icons",
        intro:
          "Current verified project icons for people building sign-in flows, app showcases, and directory experiences.",
        blocks: [{ type: "iconDownloads" }],
      },
    ],
  },
  {
    slug: "sdk-reference",
    group: "Reference",
    status: "Stable",
    navTitle: "SDK reference",
    title: "Login with Atmosphere SDK reference",
    description:
      "Browser attributes, helper methods, server verifier exports, callback parameters, token claims, and common verifier errors.",
    summary: [
      "`/atmosphere-login.js` gives the button its look.",
      "`/atmosphere-login-server.js` starts a login and checks how it ended.",
      "Both have numbered versions under `/sdk/` that never change.",
    ],
    primaryCta: { label: "Add button", href: "/docs/add-button" },
    secondaryCta: { label: "Verify token", href: "/docs/verify-token" },
    nextSteps: [
      {
        title: "API reference",
        body: "Review hosted routes, JWKS, validator API, and local tasks.",
        href: "/docs/reference",
        label: "Open",
      },
      {
        title: "Troubleshooting",
        body: "Map verifier errors to concrete fixes.",
        href: "/docs/troubleshooting",
        label: "Debug",
      },
    ],
    sections: [
      {
        id: "browser",
        eyebrow: "Browser",
        title: "Static browser SDK",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/atmosphere-login.js",
            body:
              "Enhances `[data-atmosphere-login]` buttons and exposes `window.AtmosphereLogin` helpers.",
          },
          {
            type: "table",
            columns: ["Attribute", "Purpose"],
            rows: [
              [
                "data-atmosphere-login",
                "Makes this link or button a Login with Atmosphere button.",
              ],
              [
                "data-atmosphere-theme",
                "`dark` (the default), `light`, `auto` or `none`.",
              ],
              [
                "data-client-id",
                "Only without a server: your registered client ID.",
              ],
              [
                "data-return-uri",
                "Only without a server: the exact address people come back to.",
              ],
              [
                "data-state",
                "Only without a link: a `state` your server made. Without it, the script makes one.",
              ],
              [
                "data-atmosphere-origin",
                "Another Login with Atmosphere deployment, for testing.",
              ],
            ],
          },
          {
            type: "table",
            columns: ["Function", "Purpose"],
            rows: [
              [
                "AtmosphereLogin.continue(options)",
                "Open the picker from your own code.",
              ],
              [
                "AtmosphereLogin.buildUrl(options)",
                "Make the picker’s address and its `state`, without going there.",
              ],
              [
                "AtmosphereLogin.consumeSelection(options)",
                "Read the answer on your return page, then clear it from the address bar. Pass `clearUrl: false` to leave the address alone.",
              ],
              [
                "AtmosphereLogin.refresh()",
                "Dress buttons you’ve just added. The script notices new ones by itself, so you rarely need this.",
              ],
            ],
          },
          {
            type: "table",
            columns: ["Event", "When"],
            rows: [
              [
                "atmosphere-login:start",
                "The browser is on its way to the picker.",
              ],
              [
                "atmosphere-login:error",
                "The button is missing something. `event.detail.error` says what.",
              ],
            ],
          },
        ],
      },
      {
        id: "server",
        title: "Server verifier",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/atmosphere-login-server.js",
            body:
              "ES module helper for server-side callback verification in Deno, Node-compatible runtimes, and examples.",
          },
          {
            type: "table",
            columns: ["Export", "Purpose"],
            rows: [
              [
                "createAtmosphereLogin(options)",
                "Takes `clientId`, `returnUri` and optionally `scope`, `replayStore` and `atmosphereOrigin`. Gives you the two functions below.",
              ],
              [
                "start()",
                "Returns `url`, `cookie` and `state`. Redirect to the `url` and set the `cookie`.",
              ],
              [
                "finish(request)",
                "Returns `{ ok: true, account, claims, cookie }` or `{ ok: false, error, cancelled, cookie }`. Set the `cookie`, which clears the one from `start()`.",
              ],
              [
                "verifyAtmosphereLoginCallback(options)",
                "The check by itself, for apps that keep their own `state`.",
              ],
              [
                "verifyAtmosphereSelectionToken(options)",
                "Checks one token against what you expect.",
              ],
              [
                "createMemoryReplayStore()",
                "What the helper uses until you pass your own `replayStore`.",
              ],
              [
                "fetchAtmosphereLoginPublicJwkForToken(token)",
                "Gets the public key a token was signed with. Keys are kept for 5 minutes, and used for longer if we can’t be reached.",
              ],
            ],
          },
        ],
      },
      {
        id: "request",
        title: "Picker request parameters",
        blocks: [
          {
            type: "table",
            columns: ["Parameter", "Required", "Meaning"],
            rows: [
              ["client_id", "Yes", "Registered app client ID."],
              [
                "return_uri",
                "Yes",
                "Exact callback URL for the selection token.",
              ],
              [
                "state",
                "Yes",
                "App nonce returned in params and token claims.",
              ],
              ["scope", "No", "Picker context; not an app OAuth grant."],
            ],
          },
        ],
      },
      {
        id: "callback",
        title: "Callback payload",
        blocks: [
          {
            type: "code",
            language: "txt",
            caption: "Query parameters",
            code: `selection_token=eyJ...
client_id=https://app.example.com/oauth/client-metadata.json
state=generated-state
did=did:plc:...
handle=alice.example
iss=https://login.atmosphereaccount.com`,
          },
          {
            type: "table",
            columns: ["Token claim", "Meaning"],
            rows: [
              [
                "iss",
                "Login with Atmosphere deployment that signed the token.",
              ],
              ["aud", "Registered app client ID."],
              ["sub", "Selected ATProto account DID."],
              ["handle", "Selected account handle at selection time."],
              ["pds_url", "Optional known host/PDS hint."],
              ["return_uri", "Callback URL the token was delivered to."],
              ["state", "App nonce."],
              ["app_name", "Picker app identity shown to the user."],
              ["iat / exp", "Short token lifetime."],
              ["jti", "Replay key."],
            ],
          },
        ],
      },
      {
        id: "errors",
        title: "Verifier errors",
        blocks: [
          {
            type: "table",
            columns: ["Error", "Usually means"],
            rows: [
              [
                "missing selection_token",
                "The callback URL is wrong or the picker did not complete.",
              ],
              [
                "client_id parameter mismatch",
                "The callback does not match the expected app.",
              ],
              [
                "state parameter mismatch",
                "The app lost or changed the initiating nonce.",
              ],
              [
                "invalid signature",
                "The token is malformed or signed by the wrong key.",
              ],
              [
                "issuer mismatch",
                "The expected Login with Atmosphere deployment is wrong.",
              ],
              [
                "audience mismatch",
                "The token was not minted for this app client ID.",
              ],
              [
                "return URI mismatch",
                "The callback does not match the token claim.",
              ],
              ["replayed token", "The `jti` has already been used."],
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "reference",
    group: "Reference",
    status: "Stable",
    navTitle: "API reference",
    title: "Reference",
    description:
      "Routes, scripts, files, and helper contracts exposed by Atmosphere Account.",
    summary: [
      "Use `/atmosphere-login.js` for the button and `/atmosphere-login-server.js` on your server.",
      "Use `/oauth/jwks.json` to verify selection tokens.",
      "Use `/api/hosts/dashboard/validate` only for optional host compatibility manifests. The endpoint name is legacy; validated metadata is not account-control delegation.",
    ],
    sections: [
      {
        id: "login",
        eyebrow: "Login with Atmosphere",
        title: "Login endpoints",
        blocks: [
          {
            type: "endpoint",
            method: "GET",
            path: "/login/select",
            body:
              "Hosted account picker. Requires `client_id`, `return_uri`, and `state` query parameters.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/oauth/jwks.json",
            body:
              "Public JWKS used by relying apps to verify Login with Atmosphere selection tokens.",
          },
          {
            type: "endpoint",
            method: "POST",
            path: "/api/login/selection",
            body:
              "Debug/verification endpoint for development consoles. Send `token` plus expected `client_id`, `return_uri`, `state`, and `iss`; browser-readable responses are limited to registered app return origins, and production apps should verify locally with the JWKS.",
          },
        ],
      },
      {
        id: "host-dashboard",
        eyebrow: "Host Compatibility",
        title: "Optional host manifest files and endpoints",
        blocks: [
          {
            type: "callout",
            title: "Legacy naming",
            body:
              "These files and endpoints still include `dashboard` in their paths for compatibility. They validate optional host metadata only. PDS-owned account management remains on the host account page.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/atmosphere-host-dashboard.schema.json",
            body: "JSON Schema for the optional host compatibility manifest.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/examples/atmosphere-host-dashboard.example.json",
            body: "Example manifest hosts can copy and adapt.",
          },
          {
            type: "endpoint",
            method: "GET",
            path: "/api/hosts/dashboard/validate?host=host.example",
            body: "Fetches and validates a published host manifest.",
          },
        ],
      },
      {
        id: "tasks",
        title: "Local tasks",
        blocks: [
          {
            type: "code",
            language: "sh",
            code: `deno task host:dashboard:check host.example
deno task check`,
          },
        ],
      },
    ],
  },
];

export const defaultDocsSlug = "overview";

export function getDocsPage(slug: string): DocsPage | null {
  return docsPages.find((page) => page.slug === slug) ?? null;
}

export function groupedDocsPages(): Array<
  { group: string; pages: DocsPage[] }
> {
  const groups = new Map<string, DocsPage[]>();
  for (const page of docsPages) {
    const pages = groups.get(page.group) ?? [];
    pages.push(page);
    groups.set(page.group, pages);
  }
  return [...groups.entries()].map(([group, pages]) => ({ group, pages }));
}
