# Atmosphere Account Platform Roadmap

Atmosphere Account is becoming a developer platform with three layers:

- universal sign-in picker for apps,
- host account routing and optional compatibility metadata for PDS hosts,
- docs, examples, and conformance tooling for the developer community.

## Build Cycles

### Cycle 1: Contract Foundation

- Harden `/signin`, `/login/select`, `/account`, `/hosts`, and OAuth dev flow.
- Publish Login with Atmosphere v0.1 docs.
- Add reusable selection-token verification helpers.
- Add host service records and honest account-routing fallbacks.
- Test token verification, invalid requests, and PDS account-route states.

### Cycle 2: Host Routing And Conformance

- Make `/account` list the hosts and app that the logged-in account runs, and
  nothing else. Nobody needs to log in here to use their account.
- Link to a host's account page from its page here, when the host publishes one.
- Publish a mock host implementation.
- Expand host service and optional manifest validation into a conformance
  runner.
- Add host-directory compatibility badges only after conformance tests.

Completed in v0.1: the mock PDS, manifest/account-route/PDS-health conformance
runner, expiring persisted results, and passing-only directory badges.

### Cycle 3: Developer Adoption

- Expand `/developer-resources` into a full "Login with Atmosphere" console.
- Add app registration metadata for trusted picker display.
- Add examples for Fresh/Deno, Next.js, and plain HTML.
- Add an end-to-end sample app that completes AT Protocol OAuth after account
  selection.

Completed examples: executable Fresh/Deno reference app, plain HTML browser
integration, Next.js App Router callback, and a Chromium E2E covering picker →
token verification → OAuth start.

### Cycle 4: Host-Owned Account Management Signals

- Add host-owned repo/blob export and migration signals to compatibility
  metadata.
- Link users to the PDS-owned account page or host-owned deep links when the
  host explicitly declares them.
- Do not build Atmosphere-owned backup, restore, recovery, key-management, grant
  revocation, device/session, account deletion, or migration controls.
- Never store plaintext recovery material, repo archives, blobs, private keys,
  or backup material.

### Cycle 5: Governance And FedCM Readiness

- Version the login and host-routing specs.
- Publish conformance tests as the compatibility authority.
- Track browser identity APIs, including FedCM, without making them a launch
  dependency.

## Security Invariants

- Login with Atmosphere never brokers app OAuth tokens.
- This site never holds people's account keys or backup material.
- Selection tokens are short-lived, signed, audience-bound, state-bound, and
  replay-detectable by relying apps through `jti`.
- Return URLs must be exact-match or trusted-origin validated.
- Host-owned controls stay visibly separate from Atmosphere-owned controls.
- This site never renders first-party controls for PDS grants, devices,
  passwords, keys, recovery, account deletion, backup/restore, or migration.
