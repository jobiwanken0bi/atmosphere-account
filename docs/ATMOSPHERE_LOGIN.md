# Login with Atmosphere v0.1

Login with Atmosphere is a shared account picker for AT Protocol apps. It helps
apps show a consistent "Login with Atmosphere" experience while preserving the
normal AT Protocol OAuth authority model.

Login with Atmosphere does **not** broker OAuth access tokens. The picker
returns a signed account-selection token, then the relying app starts its own AT
Protocol OAuth flow with the selected account.

## Adding it to an app

Public apps register first, in Developer settings. The picker refuses a client
ID it doesn't know unless it's on the developer's own computer.

The server helper has no dependencies. Save a copy in the app, and check it's
the file we published:

```sh
curl -o atmosphere-login-server.js \
  https://login.atmosphereaccount.com/sdk/1.1.0/atmosphere-login-server.js
# Prints this value back if it is
openssl dgst -sha384 -binary atmosphere-login-server.js | openssl base64 -A |
  grep -xF fIoXLSyJBmuBI6he1hSLQJEoA39+C7/Luwm5S6q3llhNviqgSExOHBysN01QcFjg
```

```js
import { createAtmosphereLogin } from "./atmosphere-login-server.js";

const atmosphere = createAtmosphereLogin({
  clientId: "https://app.example.com/oauth/client-metadata.json",
  returnUri: "https://app.example.com/login/callback",
});

// GET /login
const { url, cookie } = atmosphere.start(); // redirect to url, set cookie

// GET /login/callback
const result = await atmosphere.finish(request);
if (result.ok) startOAuth(result.account.did); // the app's own OAuth
```

The button is a link to the app's own login address. The script gives it its
look, so logging in doesn't depend on it:

```html
<a href="/login" data-atmosphere-login>Login with Atmosphere</a>
<script
  src="https://login.atmosphereaccount.com/sdk/1.1.0/atmosphere-login.js"
  integrity="sha384-w9DpH8bVBXYCGoLyIJYxZdbjkpOp71285Zq+i0tNnj5AnY9C9FxWcZsYRr4rlDed"
  crossorigin="anonymous"
  async
></script>
```

`data-atmosphere-theme` can be `dark` (the default), `light`, `auto` or `none`.

An app without a server puts `data-client-id` and `data-return-uri` on a
`<button>` instead. The script then makes the `state` and keeps it in the
browser, and `AtmosphereLogin.consumeSelection()` reads the answer. It only
accepts a login this browser started in the last hour.

If the picker is down, the app's own OAuth still works. The examples keep an
"enter your handle" form beside the button that goes straight to it.

### A Create an Account button

`data-atmosphere-login="create"` makes the button say "Create an Account", and
`atmosphere.start({ create: true })` (or `prompt=create` in the address) opens
the picker on the list of hosts. What comes back depends on the app:

- **By default, the finished account.** People sign up at the host for Login
  with Atmosphere, and the picker hands the new account over like any other. The
  app's own OAuth then has to ask the same host again. The standard host
  software doesn't keep someone logged in after a signup, so they type their new
  password a second time and approve a second app.
- **With `signup: true`** (`signup=host` in the address), **the host's
  address.** The app starts its own OAuth there with `prompt=create`. People
  sign up once, approve only the app, and the picker never sees the new account.
  Both official OAuth libraries can do this.

An app that never said `signup` is never sent a host. Its token has another
`typ`, so older helpers and hand-written checks refuse it instead of taking it
for a login.

`/docs/create-account` is the guide for apps.

### Versions

`/atmosphere-login.js` and `/atmosphere-login-server.js` are always the latest.
Numbered copies under `/sdk/<version>/` never change, and every example pins one
with its integrity value from `lib/atmosphere-login-release.ts`. To release one,
raise the version in both files, then run `deno task login:release` and
`deno task docs:examples`. A test fails when the latest files differ from their
numbered copy, or an example names an older one.

## Local development with the hosted picker

The hosted picker accepts HTTP client IDs and return URLs on `localhost`,
`127.0.0.1`, and `[::1]`. These are browser handoff URLs; Atmosphere never
fetches local client metadata. Other HTTP hosts and private-network HTTPS URLs
remain unsupported.

An unregistered local metadata URL can return to the same origin, including the
same port. For AT Protocol's special `http://localhost/` client ID (no port or
path), the return URL must match a declared `redirect_uri`, with its port
ignored. Without declarations, only `http://127.0.0.1/` and `http://[::1]/` are
allowed, with any port. Declared callbacks for this special client ID must use a
loopback IP (`127.0.0.1` or `[::1]`). Include the selection callback path in the
declaration:

```ts
const clientId = "http://localhost/?redirect_uri=" +
  encodeURIComponent("http://127.0.0.1/selected");
AtmosphereLogin.continue({
  clientId,
  returnUri: "http://127.0.0.1:5173/selected",
});
```

Local clients use the hosted picker without registration, so shared localhost
client IDs cannot be claimed by another developer. Hosted environment
registration still requires public HTTPS URLs. Registered environments always
use their exact return-URL allow-list, including ports. Local clients remain
labelled as development apps; HTTP loopback support does not confer production
trust. The relying app still performs its own AT Protocol OAuth flow and
validates the signed selection.

## Launch Behavior

The picker opens in the app's own tab and returns to the registered
`return_uri`. There is no popup: browsers block them, turn them into tabs, and
cut them off from the page that opened them. Scripts and buttons that still ask
for one use the same tab.

Native mobile apps should open the picker URL in the platform authentication
browser (`ASWebAuthenticationSession` on Apple platforms or a Custom Tab on
Android) and return through an app/universal link.

## Picker Presentation

The picker shows remembered browser accounts and the requesting app's trust
status. Trusted and local development apps use a compact status pill. Unverified
apps receive an expanded warning before account selection. Blocked apps cannot
open the picker.

“Use Another Account” expands the full Login with Atmosphere flow inside the
picker, so the requesting app and return path remain in place. Its Create
Account page searches the grouped account-host directory by host name, domain,
description, or location. Hosts that advertise direct OAuth account creation in
their standard OAuth `prompt_values_supported` metadata return the new account
to the app. Hosts that only have their own sign-up page are marked with an
arrow, open in a new tab, and don't return. Directory maintenance discovers and
caches this support independently of host-owned profile/capability records.
Public reads use cached evidence only; `deno task host:signup:discover --force`
refreshes it explicitly. Evidence is bound to the exact current service
endpoint, rechecked daily, and expires after 48 hours; negative results retry
after 15 minutes. The background discovery step has a separate 45-second budget
and non-abort failures do not prevent existing profile maintenance. Open signup
and invite-required status come from directory enrollment metadata (or
`describeServer` for otherwise unknown trusted hosts), never from
`prompt=create` alone. Login with Atmosphere starts OAuth from that host with
`prompt=create`; the host owns signup, invite-code entry, credentials, and
recovery, then returns the new account to the picker. The picker immediately
hands the account back to the requesting app, which starts its own AT Protocol
OAuth flow. Login with Atmosphere requests only the authentication-level
`atproto` scope for this picker leg. Picker results must also be recently active
or directly reachable and independently public: claimed, verified, seeded, or
backed by fresh detected public enrollment intent. A separate signup URL or an
Atmosphere-specific capability declaration is not required. Operator opt-out,
closed enrollment, endpoint changes, expired evidence, and unsupported metadata
remove a provider from the direct creation choices. Raw relay-observed personal
PDSes without public enrollment evidence are never offered.

Host-first signup also supports authorization-server-only entryways such as
`https://bsky.social`: after a protected-resource 404, creation discovery checks
AS metadata at that same origin. Malformed metadata, redirects, and outages do
not trigger this fallback. Callback verification still resolves the returned DID
to its actual PDS and checks the authorization-server issuer.

Creating an account authenticates that identity to the picker and resumes the
original app request automatically. It does not grant the destination app any
PDS permissions. The app completes its own OAuth authorization with its own
client ID and scopes, and the standard host software asks for the new password
again. An app that starts signups itself (`signup=host`) skips all of this: it's
sent the host, and the account is made for it directly. Tokens issued to the
picker are never passed to the destination app.

## Who owns a client ID

A client ID is usually an address on the app's website, so its owner is whoever
runs that website. Registering first isn't enough: the owner can publish their
DID as `owner_did` for that client ID in `/.well-known/atmosphere-login.json`,
then register it to take it over. Trust doesn't move with it.

Only an admin can block or unblock an app, at any time. A blocked app's owner
can't delete it, register more, or hand the client ID on. If somebody else's
blocked registration is in the way, the website's owner can still take the
client ID over as above. That only works when the blocked one sent people to
another website. Otherwise, ask us.

One account can register up to 50 client IDs.

## App-owned login environments

An owner-managed Login with Atmosphere configuration belongs to one live app
profile. The signed-in DID must control that profile; an account that manages
only an account host cannot create a login environment.

The app profile supplies the name, homepage, and logo shown in the picker. Those
fields are not copied into an editable registration form. A profile can have
several technical environments—for example web, verified HTTPS app links for
native apps, staging, or local development—and each environment keeps its own
client ID, exact return-URL allow-list, review state, and optional preferred
account host. Custom app URL schemes are not accepted. If the linked profile
identity changes, its stored trust decision is reset before the new identity can
be presented as trusted.

Legacy registrations are linked automatically only when their owner DID controls
exactly one live app profile. Ambiguous, host-only, and orphaned rows remain
inactive; they are never trusted as standalone app identities. Resolve a legacy
account with several app profiles before setting up a new environment. Owners
can remove inactive environments from the cleanup view. If the same DID later
controls exactly one app profile, those environments relink automatically;
otherwise the site never guesses which app they belong to.

A registered app may set an optional `preferredAccountHost`. The host is pinned
first and labelled “Recommended by [app]”, but users can choose any other host.
This field is accepted only when the host is joinable and managed by the app's
DID. Ownership, signup URL, and joinable status are checked again when the
picker opens. A request URL cannot nominate a preferred host.

For local visual testing, `GET /dev/login-picker` seeds four fictional saved
accounts with profile portraits and opens the redirect picker. The route and its
avatar mapping are disabled in hosted production environments.

## Selection Token

After selection, Login with Atmosphere redirects to `return_uri` with:

- `iss`
- `client_id`
- `did`
- `handle`
- `state`
- `selection_token`

The `selection_token` is an ES256 JWT with `typ:
atmosphere-login+jwt`.

Claims:

- `iss`: Login with Atmosphere origin.
- `aud`: the requesting `client_id`.
- `sub`: selected account DID.
- `handle`: selected account handle, checked in the last 24 hours, or in the
  last 7 days while handles can't be looked up. It's the DID when the handle
  doesn't work or hasn't been checked for longer than that.
- `pds_url`: selected account PDS URL when known.
- `return_uri`: exact redirect target used for this selection.
- `state`: app nonce.
- `scope`: optional request hint.
- `app_name`: display name shown in the picker.
- `iat`: issued-at seconds.
- `exp`: expiry seconds.
- `jti`: unique token id. Apps should store/reject reused IDs in durable storage
  until the token expires.

When an app sends `signup=host` and the person wants a new account, the answer
has `signup_host` instead of `did` and `handle`. The `typ` of its token is
`atmosphere-signup+jwt`. It has a `signup_host` claim, the public HTTPS address
of a host that took signups a moment ago, and no `sub`, `handle` or `pds_url`.
Every other claim is the same.

## Verification

`atmosphere.finish(request)` checks all of this. An app that does it by hand
must verify:

- the JWT signature, using the key in `/oauth/jwks.json` with the token's `kid`.
- `typ` is `atmosphere-login+jwt`, or `atmosphere-signup+jwt` if it sent
  `signup=host`.
- `iss` equals `https://login.atmosphereaccount.com`.
- `aud` equals its `client_id`, once both are parsed as addresses.
- `state` equals the state it made for this browser.
- `return_uri` equals the address receiving the token.
- `exp` has not passed and `iat` is recent, allowing for clocks up to 30 seconds
  apart.
- `jti` has not been used before. The helper remembers used ones in one process,
  so apps on several servers pass a shared `replayStore`.

When the keys can't be downloaded, the helper keeps using its last copy for up
to 24 hours and asks again at most every 30 seconds. It never throws because of
what a visitor sent: `result.code` says what went wrong, in words that don't
change.

**A verified token is not a login.** It says which account someone chose in this
browser, not that the account is theirs. The app must start its own AT Protocol
OAuth with that account and only sign the person in when the `sub` it gets back
is the same DID. For a new account there's no DID to compare. The app checks
that the account's own host uses the authorization server that answered, which
the official libraries do, and that it's the browser that started.

Users manage the resulting PDS OAuth grants, devices, passwords, account
security, backups, recovery, deletion, and migration at their host-owned PDS
account page, usually `/account` on their PDS service endpoint. Choosing an
account in the picker doesn't log anyone in to this site, and this site keeps no
record of which apps they choose. Saved accounts live in a signed cookie in the
person's browser, and Edit Saved Accounts in the picker removes them. The
reference interface is documented in the official
[AT Protocol account-management guide](https://atproto.com/guides/account-management).

## Security Boundary

Login with Atmosphere is an account picker and signed handoff. It is not:

- an OAuth token exchange service,
- a grant revocation authority,
- a device or session manager,
- a password, recovery, or account deletion surface,
- a key backup service,
- a PDS migration proxy.

OAuth authorization, PDS tokens, app sessions, account-host credentials, and
host-owned recovery remain outside the picker's authority.
