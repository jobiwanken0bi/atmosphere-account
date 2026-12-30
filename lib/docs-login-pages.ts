import {
  browserOnlyButtonSnippet,
  loginButtonSnippet,
} from "./atmosphere-login-snippets.ts";
import { LOGIN_SDK_RELEASE, loginSdkPath } from "./atmosphere-login-release.ts";
import { ATSTORE_URL } from "./app-discovery.ts";
import { DOCS_EXAMPLES } from "./docs-examples.ts";
import type { DocsBlock, DocsOrigins, DocsPage } from "./platform-docs.ts";

const LOGIN_ORIGIN = "https://login.atmosphereaccount.com";
const APP = {
  clientId: "https://app.example.com/oauth/client-metadata.json",
  returnUri: "https://app.example.com/login/callback",
};

/** What someone pastes into their coding agent. */
export function agentPrompt(site: string): string {
  return `Add Login with Atmosphere to this app. Read ${site}/docs/atmosphere-login.md first and follow it, using the framework and database this app already has. Get it working on this computer, run the checks in that guide, then tell me what’s left for me to do.`;
}

/** Save the server helper, and check it's the one we published. */
function downloadHelper(login: string, file: string): string {
  const name = "atmosphere-login-server.js";
  const hash = LOGIN_SDK_RELEASE.integrity[name].replace("sha384-", "");
  return `curl -o ${file} ${login}${loginSdkPath(name)}

# Prints this value back if it’s the file we published, and nothing if it isn’t
openssl dgst -sha384 -binary ${file} | openssl base64 -A | grep -xF '${hash}'`;
}

/** An example app's file, pointed at this deployment. */
export function exampleCode(
  file: keyof typeof DOCS_EXAMPLES,
  login = LOGIN_ORIGIN,
): string {
  const code: string = DOCS_EXAMPLES[file];
  if (login === LOGIN_ORIGIN) return code;
  return code.replaceAll(LOGIN_ORIGIN, login).replace(
    "createAtmosphereLogin({\n",
    (start) => `${start}  atmosphereOrigin: "${login}", // Only for testing\n`,
  );
}

const nextFile = (
  file: string,
  { login }: DocsOrigins,
): DocsBlock => ({
  type: "code",
  language: file.endsWith("x") ? "tsx" : "ts",
  caption: file,
  code: exampleCode(
    `nextjs-atmosphere-login/${file}` as keyof typeof DOCS_EXAMPLES,
    login,
  ),
});

/** Checked against @atproto/oauth-client-node 0.6.1, whose own guide is behind. */
const STAY_LOGGED_IN_CLIENT =
  `import { JoseKey, NodeOAuthClient, TokenRevokedError } from "@atproto/oauth-client-node";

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

const USED_LOGINS_TABLE = `create table used_logins (
  id text primary key, -- This is what stops a second use
  expires_at timestamptz not null
);
create index used_logins_expires_at on used_logins (expires_at);

-- Every hour or so
delete from used_logins where expires_at < now() - interval '1 minute';`;

const MAKE_A_KEY =
  `node -e 'import("@atproto/oauth-client-node").then(async ({ JoseKey }) => console.log(JSON.stringify((await JoseKey.generate(["ES256"], "key-1")).privateJwk)))'`;

export function loginDocsPages(origins: DocsOrigins): DocsPage[] {
  const { site, login } = origins;
  return [
    {
      slug: "overview",
      group: "Start",
      navTitle: "Overview",
      title: "Atmosphere Account docs",
      description:
        "Add Login with Atmosphere to your app, or connect the account host you run.",
      sections: [
        {
          id: "start",
          title: "What are you building?",
          blocks: [
            {
              type: "cards",
              items: [
                {
                  title: "An app",
                  body: "A working login you can run in a few minutes.",
                  href: "/docs/atmosphere-login",
                },
                {
                  title: "An app, with a coding agent",
                  body: "One prompt to paste, and what’s left for you to do.",
                  href: "/docs/agents",
                },
                {
                  title: "An account host",
                  body: "Get listed, and send people to your account page.",
                  href: "/docs/host-dashboard",
                },
              ],
            },
          ],
        },
        {
          id: "how-it-works",
          title: "How login works",
          blocks: [
            {
              type: "steps",
              items: [
                {
                  title: "They press the button",
                  body: "Your app sends them to Login with Atmosphere.",
                },
                {
                  title: "They choose an account",
                  body:
                    "One saved in this browser, one they type in, or a new one.",
                },
                {
                  title: "Their host checks it’s them",
                  body:
                    "Your app starts its own AT Protocol OAuth with that account. The host asks for a password if it needs one, and whether to let your app in.",
                },
                {
                  title: "They’re back in your app",
                  body:
                    "The host has told you who they are, so you can log them in.",
                },
              ],
            },
            {
              type: "callout",
              tone: "amber",
              title: "Choosing an account isn’t logging in",
              body:
                "The second step only says which account someone picked. The third proves that it’s theirs, and your app always does that one itself.",
            },
          ],
        },
        {
          id: "who-does-what",
          title: "Who does what",
          intro:
            "This site never sees a password or your app’s tokens, and keeps no record of which apps anyone uses.",
          blocks: [
            {
              type: "table",
              columns: ["What", "Who"],
              rows: [
                ["Choosing which account to use", "Login with Atmosphere"],
                [
                  "Letting your app in, and its tokens",
                  "The person’s account host, straight to your app",
                ],
                ["Your app’s own login session", "Your app"],
                [
                  "Passwords, devices, connected apps, backups, moving and deleting an account",
                  "The person’s account host",
                ],
                [
                  "Finding a host",
                  "The [host directory](/hosts) on this site",
                ],
                ["Finding and reviewing apps", `[ATStore](${ATSTORE_URL})`],
              ],
            },
          ],
        },
      ],
    },
    {
      slug: "agents",
      group: "Start",
      navTitle: "Coding agents",
      title: "Set it up with a coding agent",
      description:
        "Claude Code, Codex, Cursor and others can do most of this for you. These docs are written so they can follow them.",
      sections: [
        {
          id: "prompt",
          title: "Paste this in",
          intro: "Open your agent in your app’s folder and give it this.",
          blocks: [
            {
              type: "code",
              language: "text",
              caption: "Prompt",
              wrap: true,
              code: agentPrompt(site),
            },
          ],
        },
        {
          id: "your-part",
          title: "What only you can do",
          intro:
            "Your agent can get login working on your computer by itself. It needs you for these.",
          blocks: [
            {
              type: "list",
              items: [
                "**Log in once** to see it work, with your own account.",
                "**Register your app** before it goes online. That’s done [in Developer settings](/docs/register-app), logged in as the account that represents your app. Your agent can tell you what to type.",
                "**Add the private key** to your hosting service’s secrets. Don’t paste it into a chat.",
              ],
            },
          ],
        },
        {
          id: "plain-text",
          title: "These docs as plain text",
          intro:
            "Every page is also Markdown, made from the same source, so it’s never behind.",
          blocks: [
            {
              type: "table",
              columns: ["Address", "What it is"],
              rows: [
                ["`/llms.txt`", "A list of every page, with what it’s for."],
                ["`/llms-full.txt`", "All of the docs in one file."],
                [
                  "`/docs/atmosphere-login.md`",
                  "One page. Add `.md` to the address of any docs page.",
                ],
                [
                  "`Accept: text/markdown`",
                  "Send this header with a page’s usual address and you get the Markdown.",
                ],
              ],
            },
          ],
        },
      ],
    },
    {
      slug: "atmosphere-login",
      group: "Start",
      navTitle: "Add login",
      title: "Add Login with Atmosphere",
      description:
        "A whole login you can run on your computer now, then move into your app. There’s nothing to register until you go online.",
      primaryCta: {
        label: "Try the Example",
        href: "/examples/atmosphere-login/app",
      },
      secondaryCta: { label: "Register Your App", href: "/docs/register-app" },
      sections: [
        {
          id: "quickstart",
          title: "Run it on your computer",
          intro:
            "You need Node 22 or later. In a project you already have, skip the first line. If it uses `require`, it can stay that way: name these two files `.mjs`, and load yours with `import()`.",
          blocks: [
            {
              type: "code",
              language: "sh",
              caption: "Set up",
              code: `npm init -y && npm pkg set type=module
npm install @atproto/oauth-client-node
${downloadHelper(login, "atmosphere-login-server.js")}`,
            },
            {
              type: "code",
              language: "js",
              caption: "server.js",
              code: exampleCode("node-atmosphere-login/server.js", login),
            },
            {
              type: "paragraph",
              body:
                "Run `node server.js` and open `http://127.0.0.1:3000`. Use `127.0.0.1`, not `localhost`: to a browser they’re different sites, and the login’s cookie only works on one.",
            },
          ],
        },
        {
          id: "check",
          title: "Check that it works",
          intro:
            "These need no account and no browser. Run them while the server is running.",
          blocks: [
            {
              type: "code",
              language: "sh",
              caption: "Four checks",
              code:
                `# 1. Prints a location at ${login}/login/select, and a cookie
curl -si http://127.0.0.1:3000/login | grep -iE '^(location|set-cookie):'

# 2. Prints 200: the picker accepts your client ID and return URL
curl -s -o /dev/null -w '%{http_code}\\n' "$(curl -s -o /dev/null -w '%{redirect_url}' http://127.0.0.1:3000/login)"

# 3 and 4. Each prints a redirect to one of your own pages, and no session cookie:
# made-up answers don’t log anyone in
curl -si 'http://127.0.0.1:3000/login/callback?state=made-up' | grep -iE '^(http|location|set-cookie)'
curl -si 'http://127.0.0.1:3000/oauth/callback?code=made-up&state=made-up' | grep -iE '^(http|location|set-cookie)'`,
            },
            {
              type: "paragraph",
              body:
                "If the second doesn’t print 200, open that address. The page says what’s wrong, and [Troubleshooting](/docs/troubleshooting) says how to fix it.",
            },
            {
              type: "paragraph",
              body:
                'Once your OAuth client uses your database, run `await oauth.authorize("bsky.app")` once. It should return an address at that account’s host and leave a row in your `stateStore`. Nobody is logged in by it.',
            },
            {
              type: "paragraph",
              body:
                "Then log in yourself in a browser. You should end up back on the page with your name, and **Log Out** should take you back to the button.",
            },
          ],
        },
        {
          id: "your-app",
          title: "Move it into your app",
          intro:
            "Your app needs these addresses. The example has each one, in order.",
          blocks: [
            {
              type: "table",
              columns: ["Address", "What it does"],
              rows: [
                [
                  "`GET /login`",
                  "`picker.start()` makes the picker’s address and a cookie. Redirect with both.",
                ],
                [
                  "`GET /signup`",
                  "The same with `picker.start({ create: true })`, for [people who need an account](/docs/create-account).",
                ],
                [
                  "`GET /login/callback`",
                  "`picker.finish(request)` checks who they chose. Start your own OAuth with `result.account.did`, or at `result.signupHost` for a new account.",
                ],
                [
                  "`GET /login/handle`",
                  "The same from a handle they typed, for [when the picker is down](/docs/atmosphere-login#outage).",
                ],
                [
                  "`GET /oauth/callback`",
                  "Their host says who they are. Log them in here, and nowhere else.",
                ],
                [
                  "`POST /logout`",
                  "End your session, and give up your access at their host.",
                ],
                [
                  "`GET /oauth/client-metadata.json` and `/oauth/jwks.json`",
                  "What hosts read about your app once it’s online.",
                ],
              ],
            },
            {
              type: "list",
              items: [
                '`finish()` takes a web `Request`, or the `req` from Node and Express. In Express, answer with `res.append("set-cookie", cookie)` for each cookie, then `res.redirect(303, url)`.',
                "Replace the three `Map`s with tables in your database. The two for OAuth keep plain JSON under a text key, and their functions can be `async`. Clear `stateStore` rows after an hour, and encrypt what’s in `sessionStore`.",
                "**Only need to know who someone is?** Call `session.signOut()` in `/oauth/callback` once the DID matches. That gives your access back at once, so `sessionStore` can stay in memory and logging out only ends your own session.",
                "Show people their `handle`. We’ve checked that it belongs to that account, and it’s the DID when an account has no working name.",
                "Already have AT Protocol OAuth? Keep it. Swap your handle box for the button, and call your existing start function with `result.account.did`. Leave `signup` out until yours can [ask for a new account](/docs/create-account#add) too.",
                "Using something else? There’s a guide for [Next.js](/docs/nextjs), for [other languages](/docs/verify-token), and for [apps without a server](/docs/add-button#javascript).",
              ],
            },
          ],
        },
        {
          id: "rules",
          title: "Rules you can’t skip",
          blocks: [
            {
              type: "list",
              items: [
                "**Never log anyone in from the picker’s answer.** It says which account someone chose, not that it’s theirs. Wait for your own OAuth.",
                "**Check who comes back.** The DID your OAuth returns must be the one they chose, in the browser that started. The example does both by comparing `state`. Nobody has chosen a DID for a new account, so there only the browser has to match.",
                "**Match addresses exactly.** The client ID and return URL must be the ones you registered, down to the last slash.",
                "**Remember people by DID.** Handles can change, and DIDs can’t. Save the handle only to show it.",
                "**Keep your tokens to yourself.** Nothing from your OAuth goes to Login with Atmosphere.",
                "**In a phone app, use the system’s login browser**: `ASWebAuthenticationSession` on Apple devices or a Custom Tab on Android, coming back through an HTTPS app link. Never use an embedded web view.",
              ],
            },
          ],
        },
        {
          id: "several-servers",
          title: "If you run more than one server",
          intro:
            "That includes most serverless hosting. Each answer from the picker works once, but by itself the helper only remembers used ones in its own memory. Give it somewhere shared.",
          blocks: [
            {
              type: "code",
              language: "sql",
              caption: "A table in Postgres",
              code: USED_LOGINS_TABLE,
            },
            {
              type: "code",
              language: "js",
              caption: "Using it",
              code: `const picker = createAtmosphereLogin({
  clientId,
  returnUri,
  replayStore: {
    // Save the ID and say whether it was new, in one step.
    async consume(id, expiresAtSec) {
      const added = await sql\`
        insert into used_logins (id, expires_at)
        values (\${id}, to_timestamp(\${expiresAtSec}))
        on conflict do nothing returning id\`;
      return added.length === 1;
    },
  },
});`,
            },
            {
              type: "paragraph",
              body:
                'Check it once: calling `consume("test", 0)` twice must give `true`, then `false`.',
            },
            {
              type: "paragraph",
              body:
                "Your OAuth client needs the same care: put its two stores in your database, and give it a `requestLock` that all your servers share. [Staying logged in](/docs/stay-logged-in#refreshing) explains why.",
            },
          ],
        },
        {
          id: "outage",
          title: "If Login with Atmosphere is down",
          blocks: [
            {
              type: "paragraph",
              body:
                "Your own OAuth goes straight to people’s hosts, so it still works. That’s what **Or enter your handle** is for in the example: it skips the picker and starts your OAuth. Keep it near the button. The button is only a link, so your app can’t tell when we’re down: have a setting that hides it until we’re back.",
            },
          ],
        },
        {
          id: "go-live",
          title: "Put it online",
          blocks: [
            {
              type: "steps",
              items: [
                {
                  title: "Make a private key",
                  body:
                    "Run the command below once. Save what it prints as `OAUTH_PRIVATE_KEY` in your hosting service’s secrets, and never in your code.",
                },
                {
                  title: "Set your address and name",
                  body:
                    "Set `APP_ORIGIN` to your site, such as `https://app.example.com`. The example then uses its public client ID and your key. Change `client_name` too: hosts show it to people.",
                },
                ...(login === LOGIN_ORIGIN ? [] : [{
                  title: "Use the real service",
                  body:
                    `You’re reading the docs of a test deployment, and the code here uses it. Take out \`atmosphereOrigin\` and \`data-atmosphere-origin\`, and load the button’s script from \`${LOGIN_ORIGIN}\`.`,
                }]),
                {
                  title: "Check your metadata",
                  body:
                    "Open `/oauth/client-metadata.json` on your site. Its `client_id` must be the exact address you just opened.",
                },
                {
                  title: "Register your app",
                  body:
                    "The picker doesn’t open for a public app it doesn’t know. [Register it](/docs/register-app), then log in to check.",
                },
              ],
            },
            {
              type: "code",
              language: "sh",
              caption: "Make a private key",
              code: MAKE_A_KEY,
            },
          ],
        },
        {
          id: "test-console",
          title: "Try a picker link",
          intro:
            "Make a link for the example app or one of yours, and paste in the answer to see whether it passes.",
          blocks: [{ type: "atmosphereLoginConsole" }],
        },
      ],
    },
    {
      slug: "nextjs",
      group: "Guides",
      navTitle: "Next.js",
      title: "Login with Atmosphere in Next.js",
      description:
        "The same login for the App Router. Copy these files in and it runs.",
      sections: [
        {
          id: "install",
          title: "Install",
          blocks: [
            {
              type: "code",
              language: "sh",
              caption: "In your project",
              code: `npm install @atproto/oauth-client-node
mkdir -p lib
${downloadHelper(login, "lib/atmosphere-login-server.js")}`,
            },
          ],
        },
        {
          id: "files",
          title: "Add these files",
          intro:
            "If your project keeps `app` inside `src`, put `lib` there too.",
          blocks: [
            nextFile("lib/oauth.ts", origins),
            nextFile("lib/atmosphere.ts", origins),
            nextFile("app/login/route.ts", origins),
            nextFile("app/signup/route.ts", origins),
            nextFile("app/login/callback/route.ts", origins),
            nextFile("app/login/handle/route.ts", origins),
            nextFile("app/oauth/callback/route.ts", origins),
            nextFile("app/oauth/client-metadata.json/route.ts", origins),
            nextFile("app/oauth/jwks.json/route.ts", origins),
            nextFile("app/logout/route.ts", origins),
            nextFile("app/page.tsx", origins),
          ],
        },
        {
          id: "run",
          title: "Run it",
          blocks: [
            {
              type: "code",
              language: "sh",
              caption: "Start it",
              code: "npx next dev -H 127.0.0.1",
            },
            {
              type: "paragraph",
              body:
                "Open `http://127.0.0.1:3000`, not `localhost`. Then run the [checks](/docs/atmosphere-login#check), and read [the rules](/docs/atmosphere-login#rules) and [how to put it online](/docs/atmosphere-login#go-live). They’re the same here.",
            },
          ],
        },
      ],
    },
    {
      slug: "add-button",
      group: "Guides",
      navTitle: "The button",
      title: "The Login with Atmosphere button",
      description:
        "One link and one small script. It works before the script loads, and in any framework.",
      sections: [
        {
          id: "html",
          title: "Add it",
          intro:
            "The button is a link to your own `/login` address. The script only gives it its look, so logging in still works if the script is slow or blocked. `async` keeps it from holding up the rest of your page.",
          blocks: [
            {
              type: "code",
              language: "html",
              code: loginButtonSnippet({ atmosphereOrigin: login }),
            },
            {
              type: "paragraph",
              body:
                "It has a second version for people who don’t have an account yet: [Create an Account](/docs/create-account).",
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
                  '`data-atmosphere-theme="dark"`',
                  "Black with white text. This is the default.",
                ],
                [
                  '`data-atmosphere-theme="light"`',
                  "White with a thin border.",
                ],
                [
                  '`data-atmosphere-theme="auto"`',
                  "Black in light mode, white in dark mode.",
                ],
                [
                  '`data-atmosphere-theme="none"`',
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
          title: "Versions and security policies",
          blocks: [
            {
              type: "list",
              items: [
                "**A numbered version never changes.** With `integrity`, the browser refuses the file if a single byte is different. To update, copy the tag from this page again.",
                "**The newest version** is always at `/atmosphere-login.js`, to load without `integrity`. Fixes reach you by themselves, but you’re trusting us with whatever runs on your page.",
                `**If your site has a content security policy**, add \`${login}\` to \`script-src\`. If you have a form for typing a handle, \`form-action\` has to allow \`https:\`, because it goes on to people’s hosts.`,
                "**You can also serve the file yourself.** The button still goes to the right place.",
                "**Moving from 1.0.1** takes no code changes. From 1.0.0 there are two exceptions, both without a server. If you open the address from `AtmosphereLogin.buildUrl()` yourself, keep its `state` and pass it to `consumeSelection()` as `expectedState`. And each answer can now be read only once.",
              ],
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
              code: browserOnlyButtonSnippet({
                ...APP,
                atmosphereOrigin: login,
              }),
            },
            {
              type: "code",
              language: "js",
              caption: "On your return page",
              code: `async function finishLogin() {
  try {
    const selection = AtmosphereLogin.consumeSelection({
      clientId: "${APP.clientId}",
    });
    // Start your own OAuth in the browser with the account they chose.
    if (selection) await oauthClient.signIn(selection.did);
  } catch {
    // It didn’t start in this browser, or their host didn’t answer.
    showMessage("That login didn’t work. Try again.");
  }
}

// The script loads by itself, so it may not be here yet.
if (window.AtmosphereLogin) finishLogin();
else {
  document.querySelector('script[src$="/atmosphere-login.js"]')
    .addEventListener("load", finishLogin);
}`,
            },
            {
              type: "paragraph",
              body:
                "`consumeSelection()` only accepts a login that started in this tab, on this address, in the last hour. It throws for any other, so catch that and show the button again. People can go Back from their host and choose another account, so expect a second answer. It returns `null` when there’s no answer, and when they changed their mind. Pass `onCancel`, a function, to hear about that.",
            },
            {
              type: "paragraph",
              body:
                "`oauthClient` is a `BrowserOAuthClient` from [@atproto/oauth-client-browser](https://www.npmjs.com/package/@atproto/oauth-client-browser). A page can’t check the picker’s answer the way a server can. That’s fine as long as your own OAuth decides who is logged in.",
            },
          ],
        },
        {
          id: "same-tab",
          title: "It opens in the same tab",
          blocks: [
            {
              type: "paragraph",
              body:
                'Browsers block popups, turn them into tabs and cut them off from the page that opened them. Going to the picker and back works everywhere. Buttons that still ask for `data-mode="popup"` use the same tab.',
            },
          ],
        },
      ],
    },
    createAccountPage(origins),
    {
      slug: "verify-token",
      group: "Guides",
      navTitle: "Other languages",
      title: "Use it from any language",
      description:
        "The same login without our JavaScript helper: what to send, what comes back and what to check.",
      sections: [
        {
          id: "request",
          title: "Send people to the picker",
          blocks: [
            {
              type: "endpoint",
              method: "GET",
              path: `${login}/login/select`,
              body: "Redirect to it with these in the query.",
            },
            {
              type: "table",
              columns: ["Parameter", "Value"],
              rows: [
                ["`client_id`", "Your client ID."],
                [
                  "`return_uri`",
                  "Your return URL, exactly as you registered it.",
                ],
                [
                  "`state`",
                  "A new random value for every login, up to 500 characters. Keep it in an `HttpOnly`, `SameSite=Lax` cookie.",
                ],
                [
                  "`prompt`",
                  "Optional. `create` opens it on [Create an Account](/docs/create-account).",
                ],
                [
                  "`signup`",
                  "Optional. `host` if your app can [ask a host for a new account](/docs/create-account#other-languages) itself.",
                ],
              ],
            },
          ],
        },
        {
          id: "answer",
          title: "Read the answer",
          intro: "They come back to your return URL with one of these.",
          blocks: [
            {
              type: "table",
              columns: ["When", "Query parameters"],
              rows: [
                [
                  "They chose an account",
                  "`selection_token`, `client_id`, `state`, `iss`, `did` and `handle`. Only trust what’s inside the token.",
                ],
                [
                  "They want a new account, and you sent `signup=host`",
                  "The same, with `signup_host` instead of `did` and `handle`.",
                ],
                [
                  "They changed their mind",
                  "`error=access_denied`, `client_id` and `state`",
                ],
              ],
            },
          ],
        },
        {
          id: "claims",
          title: "Check the token",
          intro:
            "`selection_token` is a JWT that lasts two minutes. Refuse it unless every one of these is true.",
          blocks: [
            {
              type: "table",
              columns: ["Part", "Must be"],
              rows: [
                [
                  "Signature",
                  `ES256, with the key from \`${login}/oauth/jwks.json\` that has the token’s \`kid\`.`,
                ],
                [
                  "`typ` in the header",
                  "`atmosphere-login+jwt`. If you sent `signup=host`, it can also be `atmosphere-signup+jwt`.",
                ],
                ["`iss`", `\`${login}\``],
                [
                  "`aud`",
                  "Your client ID, written the way a URL parser does: `https://a.example` comes back as `https://a.example/`.",
                ],
                ["`return_uri`", "The address that received it."],
                ["`state`", "The value in this browser’s cookie."],
                [
                  "`exp` and `iat`",
                  "Not past, and recent. Allow 30 seconds, because clocks differ.",
                ],
                [
                  "`jti`",
                  "One you haven’t seen. Save it until `exp`, in one step, somewhere all your servers share.",
                ],
              ],
            },
            {
              type: "paragraph",
              body:
                "`sub` is the DID they chose and `handle` is its handle. `pds_url` is there when we know their host. A signup token has none of these, only `signup_host`.",
            },
          ],
        },
        {
          id: "python",
          title: "In Python",
          blocks: [
            {
              type: "code",
              language: "python",
              caption: "login.py",
              code: exampleCode("python-atmosphere-login/login.py", login),
            },
            {
              type: "callout",
              tone: "amber",
              title: "You’re not done yet",
              body:
                "Now start your own AT Protocol OAuth with that DID, and only log them in when the `sub` it returns is the same one. The [AT Protocol site](https://atproto.com/sdks) lists libraries for other languages.",
            },
          ],
        },
      ],
    },
    stayLoggedInPage(),
    {
      slug: "register-app",
      group: "Guides",
      navTitle: "Go live",
      title: "Register your app and go live",
      description:
        "The picker only opens for public apps it knows. Registering takes a few minutes, and trusted review can come later.",
      primaryCta: { label: "Set Up Login", href: "/account/developer/apps" },
      sections: [
        {
          id: "register",
          title: "Register it",
          intro:
            "A person has to do this part, because it needs an Atmosphere account. Log in with the one that represents your app. It will own the registration.",
          blocks: [
            {
              type: "steps",
              items: [
                {
                  title: "Say who you are",
                  body:
                    "In [Developer settings](/account/developer/apps), fill in **App Name**, **Homepage** and **Logo URL**. People see them when they log in. The app doesn’t need a listing anywhere.",
                },
                {
                  title: "Add an environment",
                  body:
                    "Under **Client ID**, put the address of your client metadata, such as `https://app.example.com/oauth/client-metadata.json`.",
                },
                {
                  title: "Add your return URLs",
                  body:
                    "Under **Exact Return URLs**, put where the picker sends people back, such as `https://app.example.com/login/callback`. That isn’t your OAuth callback.",
                },
                {
                  title: "Log in to your app",
                  body: "It works straight away. Nobody has to approve it.",
                },
              ],
            },
            {
              type: "paragraph",
              body:
                "Add another environment for staging or for a second app. Each has its own client ID and return URLs. If you run an account host with the same account, you can also choose it as the **Preferred Account Host**, and the picker recommends it to people who need an account.",
            },
          ],
        },
        {
          id: "allowed-return-uris",
          title: "Which addresses work",
          blocks: [
            {
              type: "table",
              columns: ["Where your app runs", "Rule"],
              rows: [
                [
                  "Online",
                  "HTTPS only. The return URL must match a registered one exactly: scheme, host, port, path and query. There are no wildcards.",
                ],
                [
                  "On your computer",
                  "No registration. The client ID is `http://localhost/` with your addresses in it as `redirect_uri`, and they must use `127.0.0.1` or `[::1]`. Any port works.",
                ],
              ],
            },
            {
              type: "code",
              language: "text",
              caption: "On your computer",
              wrap: true,
              code:
                `client_id=http://localhost/?redirect_uri=http%3A%2F%2F127.0.0.1%3A3000%2Flogin%2Fcallback
return_uri=http://127.0.0.1:3000/login/callback`,
            },
          ],
        },
        {
          id: "states",
          title: "What people see",
          blocks: [
            {
              type: "table",
              columns: ["Your app is", "In the picker"],
              rows: [
                [
                  "New",
                  "“We haven’t reviewed this app”, with your website’s address instead of its name.",
                ],
                ["Trusted", "Your app’s name and a tick, with no warning."],
                [
                  "On your own computer",
                  "Its name, marked “In development”.",
                ],
                [
                  "Blocked",
                  "“App Unavailable”. Nobody can log in, and registering again doesn’t change it.",
                ],
              ],
            },
          ],
        },
        {
          id: "domain-manifest",
          title: "Prove your website is yours",
          intro:
            "Put this file on your homepage’s domain, at `/.well-known/atmosphere-login.json`. You need it for trusted review. It also takes your client ID back if someone else registered it first.",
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
              type: "paragraph",
              body:
                "Everything must match what you registered. `owner_did` is the account you registered with. List every app on that domain in `apps`.",
            },
          ],
        },
        {
          id: "trusted-review",
          title: "Ask for trusted review",
          intro:
            "This takes the warning away. It checks that your app is who it says it is, not that its code is safe.",
          blocks: [
            {
              type: "steps",
              items: [
                {
                  title: "Finish your identity",
                  body:
                    "Your homepage and logo must be on HTTPS, with no addresses from your own computer left in the environment.",
                },
                {
                  title: "Run the checks",
                  body:
                    "Open the environment in Developer settings. It says what to fix, and lets you test the picker.",
                },
                {
                  title: "Request it",
                  body: "Say what your app does and who runs it.",
                },
              ],
            },
            {
              type: "callout",
              tone: "amber",
              title: "Changes start it again",
              body:
                "Changing a trusted app’s name, homepage, logo or return URLs sends it back to review.",
            },
          ],
        },
        {
          id: "checklist",
          title: "Before you launch",
          blocks: [
            {
              type: "checklist",
              items: [
                "Logging in works on the public address, and so does canceling.",
                "Nobody is logged in until your own OAuth returns the DID they chose.",
                "People can log in with their handle when the picker is down.",
                "Your stores are in a database, and used logins are shared between servers.",
                "Your OAuth client signs with `private_key_jwt`, so logins last longer than two weeks.",
                "Logging out gives up your access at the person’s host.",
                "Your private key is only in your hosting service’s secrets.",
              ],
            },
          ],
        },
      ],
    },
    {
      slug: "troubleshooting",
      group: "Guides",
      navTitle: "Troubleshooting",
      title: "Fix a login that isn’t working",
      description:
        "Find the exact message you’re seeing, what it means and what to change.",
      sections: [
        {
          id: "picker-errors",
          title: "The picker doesn’t open",
          intro:
            "The page says “This App’s Login Isn’t Working”, with one of these under “For the app’s developer”.",
          blocks: [
            {
              type: "table",
              columns: ["Message", "What to do"],
              rows: [
                [
                  "`this client_id isn’t registered`",
                  "[Register your app](/docs/register-app#register) with this exact client ID. Only addresses on your own computer work without that.",
                ],
                [
                  "`return_uri must exactly match an allowed return URI for this registered app`",
                  "Copy the `return_uri` from the picker’s address into **Exact Return URLs**. Check the last slash, `www` and the query.",
                ],
                [
                  "`return_uri isn’t one of the addresses in this client_id`",
                  "On your own computer, add your return URL to the client ID as a `redirect_uri`, as [in this example](/docs/register-app#allowed-return-uris). Use `127.0.0.1`, not `localhost`.",
                ],
                [
                  "`missing client_id`, `missing return_uri` or `missing state`",
                  "Send all three. `picker.start()` does.",
                ],
                [
                  "`return_uri must use HTTPS`, or the same for `client_id`",
                  "Plain HTTP only works for `localhost`, `127.0.0.1` and `[::1]`.",
                ],
              ],
            },
          ],
        },
        {
          id: "callback-errors",
          title: "Your return URL refuses the answer",
          intro:
            "`finish()` never throws. When it says `ok: false`, `result.code` is one of these, and they never change. `result.error` has more detail in fixed words, and `result.cause` the error behind it, if there was one. Log that one, but don’t show it to people.",
          blocks: [
            {
              type: "table",
              columns: ["`result.code`", "What to do"],
              rows: [
                [
                  "`cancelled`",
                  "Nothing. They changed their mind. `result.cancelled` is true as well.",
                ],
                [
                  "`not_started`",
                  "The cookie from `start()` is missing. Set it on the same response that redirects, and keep people on one address: starting on `localhost` and returning to `127.0.0.1` loses it. It lasts an hour.",
                ],
                [
                  "`replayed`",
                  "Each answer works once, so reloading the return URL fails. Send them back to `/login`.",
                ],
                [
                  "`expired`",
                  "An answer lasts two minutes. Try again, and check your server’s clock if it keeps happening.",
                ],
                [
                  "`clock_behind`",
                  "Your server’s clock is more than 30 seconds behind.",
                ],
                [
                  "`wrong_client`",
                  "The answer was for a different client ID. Use the same one in `start()` and `finish()`.",
                ],
                [
                  "`wrong_return_uri`",
                  "`returnUri` isn’t the address the picker sent them to.",
                ],
                [
                  "`invalid_token`",
                  "Someone made the answer up, or it came from another deployment. Take out `atmosphereOrigin` unless you’re testing against one.",
                ],
                [
                  "`invalid_request`",
                  "Something in front of your app dropped or repeated part of the query.",
                ],
                [
                  "`keys_unavailable`",
                  `Your server couldn’t get our public keys, and has none from the last 24 hours. Let it reach \`${login}/oauth/jwks.json\`.`,
                ],
                [
                  "`store_unavailable`",
                  "Your `replayStore` failed. `result.cause` says why.",
                ],
              ],
            },
          ],
        },
        {
          id: "oauth-errors",
          title: "Your own OAuth fails",
          intro: "They chose an account, but don’t end up logged in.",
          blocks: [
            {
              type: "table",
              columns: ["What happens", "What to do"],
              rows: [
                [
                  "`Unknown authorization session`",
                  "Your `stateStore` forgot the login. Memory is lost when a server restarts and isn’t shared between servers, so use your database.",
                ],
                [
                  "The host says the client or its metadata is invalid",
                  "Open your client ID in a browser. It must be public, return JSON, and contain that same address as `client_id`.",
                ],
                [
                  "The host refuses the redirect address",
                  "`redirect_uris` in your client metadata must include your OAuth callback exactly. It isn’t the same as the picker’s return URL.",
                ],
                [
                  "`result.account` is `null`",
                  "They want a new account. [Ask `result.signupHost` for one](/docs/create-account#add), or leave out `signup`.",
                ],
                [
                  "`This request has expired`",
                  "They took longer than their host waits. If they were signing up, [they may have an account now](/docs/create-account#unfinished).",
                ],
                [
                  "A different account comes back",
                  "They switched accounts at their host. Don’t log them in. Send them back to `/login`.",
                ],
                [
                  "npm warns about a package inside `@atproto/oauth-client-node`",
                  "Update to the newest version. If it still warns, the fix has to come from there: `npm audit fix --force` can swap in a version that doesn’t work.",
                ],
                [
                  "Everyone is logged out after two weeks",
                  "Your app is a public client. [Give it a key](/docs/stay-logged-in#confidential-client).",
                ],
              ],
            },
          ],
        },
        {
          id: "localhost",
          title: "localhost or 127.0.0.1?",
          blocks: [
            {
              type: "table",
              columns: ["Address", "Where it goes"],
              rows: [
                [
                  "`http://localhost/`",
                  "Only in the client ID. It’s a fixed name AT Protocol gives apps in development, not a page that has to exist.",
                ],
                [
                  "`http://127.0.0.1:3000/…`",
                  "Everything else: your return URL, your OAuth callback and the address you open.",
                ],
              ],
            },
          ],
        },
      ],
    },
  ];
}

const SIGNUP_SERVER = `const picker = createAtmosphereLogin({
  clientId,
  returnUri,
  signup: true, // You can ask a host for a new account
});

// GET /signup
function signup() {
  const { url, cookie } = picker.start({ create: true });
  return redirect(url, cookie);
}

// GET /login/callback
async function loginCallback(request) {
  const result = await picker.finish(request);
  if (!result.ok) return backToLogin(result.cookie);

  const url = result.signupHost
    ? await oauth.authorize(result.signupHost, { state, prompt: "create" })
    : await oauth.authorize(result.account.did, { state });
  return redirect(url, result.cookie);
}`;

/** The login's other button, for people who are new. */
function createAccountPage({ login }: DocsOrigins): DocsPage {
  return {
    slug: "create-account",
    group: "Guides",
    navTitle: "Create Account",
    title: "A Create an Account button",
    description:
      "For people who are new. They choose a host, sign up there, and land back in your app logged in.",
    primaryCta: {
      label: "Try the Example",
      href: "/examples/atmosphere-login/app",
    },
    sections: [
      {
        id: "what-happens",
        title: "What happens",
        blocks: [
          {
            type: "steps",
            items: [
              {
                title: "They press the button",
                body:
                  "It opens on a list of hosts that can send people back to your app. If you’ve set a [preferred host](/docs/register-app#register), it comes first.",
              },
              {
                title: "They choose a host",
                body: "We send your app that host’s address, signed.",
              },
              {
                title: "They sign up there",
                body:
                  "Your app starts its own OAuth at the host and asks for a new account. The host takes their handle, email and password, then asks whether to let your app in.",
              },
              {
                title: "They’re back in your app",
                body:
                  "The host has told you who they are, so you can log them in.",
              },
            ],
          },
          {
            type: "paragraph",
            body:
              "They type their password once and approve one app: yours. This site never sees the password or the new account, so the next app they use asks for their handle once.",
          },
        ],
      },
      {
        id: "add",
        title: "Add it",
        intro:
          "The [Node](/docs/atmosphere-login#quickstart) and [Next.js](/docs/nextjs) examples already do all of this. In an app that has the login button, it’s one more link and one more way to start your OAuth.",
        blocks: [
          {
            type: "code",
            language: "html",
            caption: "Beside your login button, with the same script",
            code:
              `<a href="/signup" data-atmosphere-login="create">Create an Account</a>`,
          },
          {
            type: "code",
            language: "js",
            caption: "On your server",
            code: SIGNUP_SERVER,
          },
          {
            type: "list",
            items: [
              "**Your login button can bring back a host too**, because people can also choose Create an Account inside the picker. That’s why both go through the same callback.",
              "**A new account has no DID yet**, so your OAuth callback has none to compare. Still check that it’s the browser that started. Then find out the handle, with `oauth.identityResolver.resolve(session.did)`.",
              "**Give them an hour.** Signing up can mean waiting for an email, so keep your own cookie and your `stateStore` row that long.",
            ],
          },
        ],
      },
      {
        id: "without-signup",
        title: "If your OAuth can’t ask for an account",
        blocks: [
          {
            type: "paragraph",
            body:
              'It has to start from a host’s address instead of a handle, and send `prompt=create`. `@atproto/oauth-client-node` and `@atproto/oauth-client-browser` do both. If TypeScript doesn’t know `"create"`, update them.',
          },
          {
            type: "paragraph",
            body:
              "If yours can’t, leave out `signup`. The button still works: people make the account first, then come back to your app as if they had chosen it in the picker. It takes them longer, because they also approve Login with Atmosphere, and usually have to type their new password again to let your app in.",
          },
        ],
      },
      {
        id: "no-server",
        title: "Apps without a server",
        blocks: [
          {
            type: "code",
            language: "html",
            code: browserOnlyButtonSnippet({
              ...APP,
              atmosphereOrigin: login,
              create: true,
            }),
          },
          {
            type: "code",
            language: "js",
            caption: "On your return page",
            code: `const selection = AtmosphereLogin.consumeSelection({
  clientId: "${APP.clientId}",
});
if (selection?.signupHost) {
  await oauthClient.signIn(selection.signupHost, { prompt: "create" });
} else if (selection) {
  await oauthClient.signIn(selection.did);
}`,
          },
          {
            type: "paragraph",
            body:
              "Put `data-signup` on your login button too. The rest is the same as [for logging in](/docs/add-button#javascript). Don’t open the signup in a popup: `signInPopup()` stops waiting after five minutes.",
          },
        ],
      },
      {
        id: "other-languages",
        title: "In other languages",
        intro:
          "Add `prompt=create` and `signup=host` to the picker’s address. Check the answer [the same way](/docs/verify-token#claims), then do this with your own OAuth.",
        blocks: [
          {
            type: "list",
            items: [
              "**Start at the host.** `signup_host` is its address, and `/.well-known/oauth-protected-resource` there names the authorization server. If that’s missing, as at `https://bsky.social`, the host is the authorization server. Add `prompt=create` to the request you push to it.",
              "**Check that the account lives there.** Nobody chose a DID, so a host could name somebody else’s. Look up the DID it returns, and only log them in if that account’s own host uses the same authorization server. The official libraries do this for you.",
            ],
          },
        ],
      },
      {
        id: "unfinished",
        title: "When a signup doesn’t finish",
        blocks: [
          {
            type: "paragraph",
            body:
              "Hosts make the account first, and ask about your app second. Someone who says no then, or takes too long, has an account but isn’t logged in. So when your OAuth comes back with an error, show both buttons again and say that they can log in if they made one. The standard host software waits five minutes at a time.",
          },
        ],
      },
    ],
  };
}

function stayLoggedInPage(): DocsPage {
  return {
    slug: "stay-logged-in",
    group: "Guides",
    navTitle: "Staying logged in",
    title: "Keep people logged in",
    description:
      "How long your app stays connected to someone’s account, what makes it last, and how to let go when they log out.",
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
          "If your app has a server, this is the change that matters most. Publish a public key, and keep its private half on your server. [The example](/docs/atmosphere-login#quickstart) already does this once it’s online.",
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
              "Your cookie decides when someone has to log in to your app again. The host’s tokens decide whether your app can still act for them. If all you need is to know who someone is, your own session is enough: check the `sub`, call `session.signOut()`, and keep no tokens.",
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
          "People can take your access away at their host whenever they like. Edit Saved Accounts in the picker links to the right page for hosts we’ve checked.",
        blocks: [
          {
            type: "paragraph",
            body:
              "You aren’t told when it happens. Your next refresh fails, and `@atproto/oauth-client-node` deletes the tokens and calls `onSessionDeleted`. End your own session for that account there, and show a login button rather than an error.",
          },
        ],
      },
    ],
  };
}
