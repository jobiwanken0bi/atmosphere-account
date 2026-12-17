# Login with Atmosphere v0.1

Login with Atmosphere is a shared account picker for AT Protocol apps. It helps
apps show a consistent "Login with Atmosphere" experience while preserving the
normal AT Protocol OAuth authority model.

Login with Atmosphere does **not** broker OAuth access tokens. The picker
returns a signed account-selection token, then the relying app starts its own AT
Protocol OAuth flow with the selected account.

## Browser SDK

```html
<button
  data-atmosphere-login
  data-client-id="https://app.example.com/oauth/client-metadata.json"
  data-return-uri="https://app.example.com/auth/atmosphere/selected"
>
</button>
<script src="https://login.atmosphereaccount.com/atmosphere-login.js"></script>
```

The browser script exposes:

- `AtmosphereLogin.buildUrl(options)`
- `AtmosphereLogin.continue(options)`
- `AtmosphereLogin.continueWithAtmosphere(options)`
- `AtmosphereLogin.consumeSelection(options)`

Required options:

- `clientId`: absolute app client identifier.
- `returnUri`: absolute URL that receives the selection.

Optional options:

- `state`: caller-provided nonce. If omitted, the SDK creates one.
- `scope`: app-specific request hint displayed by Login with Atmosphere.
- `atmosphereOrigin`: alternate Login with Atmosphere origin for dev/test.
- `popup`: opt into a separate browser window. Redirecting the current page is
  the default and recommended behavior.
- `closePopupOnComplete`: close an SDK-opened popup after a valid selection
  message. Defaults to `true`.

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

Redirect mode navigates the app's existing browser tab to the picker and returns
to the registered `return_uri`. It is the default for desktop and mobile web.

Popup mode is an optional desktop convenience. The SDK centers the popup and
sizes it to the available screen, up to 800 by 900 CSS pixels with a 16-pixel
inset on each edge. Browsers may ignore those hints, promote the flow to a full
tab, or block it unless it starts directly from a user action.

Native mobile apps should open the picker URL in the platform authentication
browser (`ASWebAuthenticationSession` on Apple platforms or a Custom Tab on
Android) and return through an app/universal link. Native apps should not depend
on the JavaScript popup handoff.

## Picker Presentation

The picker shows remembered browser accounts and the requesting app's trust
status. Trusted and local development apps use a compact status pill. Unverified
apps receive an expanded warning before account selection. Blocked apps cannot
open the picker.

“Add another account” expands the full Login with Atmosphere flow inside the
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
client ID and scopes; the host may reuse its newly established login session, so
another handle/password entry is usually unnecessary. Tokens issued to the
picker are never passed to the destination app.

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
- `handle`: selected account handle.
- `pds_url`: selected account PDS URL when known.
- `return_uri`: exact redirect target used for this selection.
- `state`: app nonce.
- `scope`: optional request hint.
- `app_name`: display name shown in the picker.
- `iat`: issued-at seconds.
- `exp`: expiry seconds.
- `jti`: unique token id. Apps should store/reject reused IDs in durable storage
  until the token expires.

## Verification

Relying apps must verify:

- JWT signature using `/oauth/jwks.json`.
- `iss` equals the expected Login with Atmosphere origin.
- `aud` equals their `client_id`.
- `state` equals the state they created.
- `return_uri` equals the route receiving the token.
- `exp` has not passed and `iat` is recent.
- `jti` has not already been consumed.

After verification, the app should start its own AT Protocol OAuth flow using
the selected `handle` or DID as the login hint. OAuth tokens stay between the
app and the user's account host.

Users manage the resulting PDS OAuth grants, devices, passwords, account
security, backups, recovery, deletion, and migration at their host-owned PDS
account page, usually `/account` on their PDS service endpoint. Choosing an
account in the picker doesn't log anyone in to this site, and this site keeps no
record of which apps they choose. Saved accounts live in a signed cookie in the
person's browser, and Edit in the picker removes them. The reference interface
is documented in the official
[AT Protocol account-management guide](https://atproto.com/guides/account-management).

## Server Helper

The repo exports a Deno/TypeScript helper from `lib/atmosphere-login-sdk.ts`:

```ts
import { verifyAtmosphereSelectionToken } from "./lib/atmosphere-login-sdk.ts";

const result = await verifyAtmosphereSelectionToken({
  token,
  publicJwk,
  expectedIssuer: "https://login.atmosphereaccount.com",
  expectedAudience: "https://app.example.com/oauth/client-metadata.json",
  expectedState: state,
  expectedReturnUri: "https://app.example.com/auth/atmosphere/selected",
});
```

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
