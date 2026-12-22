# Login with Atmosphere integration examples

Atmosphere Account ships three integration levels:

- **Fresh/Deno reference app:** `/examples/atmosphere-login/app` is executable
  and performs selection-token verification, replay consumption, AT Protocol
  OAuth start, callback completion, and an app-owned session.
- **Plain HTML:** `/examples/atmosphere-login-plain.html` is the button for an
  app without a server. The script keeps the `state` in the browser, and the
  app's own OAuth decides who is signed in.
- **Next.js App Router:** `examples/nextjs-atmosphere-login` holds the button,
  the two Route Handlers and the helper's setup. A test puts it together the way
  its README says and logs in with it.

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
account to the original app automatically. Hosts that only have their own
sign-up page open in a new tab and don't return. Login with Atmosphere never
receives credentials or invite codes. An app can configure a preferred host when
its DID manages that joinable host. It is a recommendation, never a forced
choice or request parameter.
