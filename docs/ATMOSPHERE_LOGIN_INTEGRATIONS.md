# Login with Atmosphere integration examples

Atmosphere Account ships these examples:

- **Fresh/Deno reference app:** `/examples/atmosphere-login/app` is executable
  and performs selection-token verification, replay consumption, AT Protocol
  OAuth start, callback completion, and an app-owned session.
- **Node:** `examples/node-atmosphere-login/server.js` is a whole login in one
  file, on the computer or online, with a Create an Account button. A test runs
  it, logs in with it and makes an account.
- **Next.js App Router:** `examples/nextjs-atmosphere-login` is the same login
  as Route Handlers. A test puts it together the way its README says.
- **Python:** `examples/python-atmosphere-login/login.py` is the picker's half
  for any framework, with nothing of ours to install.
- **No server:** `/docs/add-button#javascript` has the button for an app that is
  only a page. The script keeps the `state` in the browser, and the app's own
  OAuth decides who is signed in.

The public docs print the Node, Next.js and Python files as they are here. After
changing one, run `deno task docs:examples`; a test fails if they differ.

Every docs page is also Markdown for coding agents: add `.md` to its address, or
ask for `text/markdown`. `/llms.txt` lists them all.

For native mobile apps, open the same picker URL in the operating system's
authentication browser (`ASWebAuthenticationSession` or an Android Custom Tab)
and return through an app/universal link, never in an embedded webview.

All examples preserve the same security boundary: Login with Atmosphere returns
a short-lived account selection, while the relying app owns AT Protocol OAuth,
tokens, and its authenticated session.

The picker also keeps account creation host-owned. “Add Another Account” stays
inside the existing picker, while the Create Account page searches account hosts
that are active or reachable. Hosts whose OAuth metadata supports
`prompt=create` keep signup inside their authorization flow and return the new
account to the original app automatically. An app that starts signups itself, as
the Node and Next.js examples do, is sent the host instead and asks it for the
account with its own OAuth. Hosts that only have their own sign-up page open in
a new tab and don't return. Login with Atmosphere never receives credentials or
invite codes. An app can configure a preferred host when its DID manages that
joinable host. It is a recommendation, never a forced choice or request
parameter.
