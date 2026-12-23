# Public hosting migration to Railway

The owner approved moving the public website and hosted login from Deno Deploy
to the existing Railway web service. This separates the hosting move from a
later runtime migration. The public URLs, OAuth client IDs, callback URLs,
cookies, signing keys, Postgres, and indexer stay in place.

[Deno's announcement](https://deno.com/blog/cloudflare) gives Deploy a six-month
shutdown window from October 2026. The runtime has a longer maintenance window;
it does not need to be replaced during the DNS change.

## Prepared state

As of December 15, 2026, the public site and login still use Deno Deploy.
Railway serves the compiled Fresh app on port 8080. Both production domains have
verified ownership. Both certificates are still issuing. Direct HTTPS
connections to the assigned Railway targets fail hostname verification. Keep
normal traffic on Deno until the application release is approved and a monitored
DNS change is authorized.

- Project: `f6fc622b-1fff-469e-9bb2-42210ac4a70c`
- Environment: production, `796c980c-e678-4d2f-96f8-618f326344d6`
- Web service: `dd06ab3e-e2d0-4b53-b4a5-124794ec9b83`
- Current service URL: `https://web-production-001c9.up.railway.app`
- DNS provider: Porkbun; keep its nameservers.

Pre-cutover checks passed against the live service: Railway-mode
`smoke:readiness` verified the direct payload and native deployment provenance,
and the full production smoke passed against the still-active Deno public
domains. The only workflow calling these smoke tasks is `production-smoke.yml`;
it passes the repository hosting variable to both its readiness and full jobs.

The Railway web service must keep these settings:

```text
FRESH_PUBLIC_SITE_URL=https://atmosphereaccount.com
FRESH_PUBLIC_LOGIN_URL=https://login.atmosphereaccount.com
ATMOSPHERE_DB_BACKEND=postgres
DENO_ENV=production
```

`ATMOSPHERE_APPVIEW_URL` and `APPVIEW_BASE_URL` must be unset on Railway so it
renders locally instead of proxying to itself. Keep all existing auth secrets
and the private Postgres reference. Retain the Deno deployment as a rollback
target through verification.

## Railway configuration

The [named Railway configuration](../.railway/railway.ts) manages only `web`,
`indexer` and `pds-inventory`. Production uses the same build triggers and
`deno task db:prepare:postgres` gate as the old deployments. The production
configuration migration skipped deploys and cleared only these services' stored
config paths. No variables, Postgres resources, backups or volumes are managed
by this partial. The legacy service JSON files remain inputs to release
selection and digest verification. Keep them aligned with the TypeScript file.
The root `railway.json` fallback contains the same preparation command.

From the project linked to production, inspect the plan without applying it.

```sh
npm ci --prefix .railway --ignore-scripts
deno test -A .railway/railway.test.ts
railway config migrate status
railway config partials list
railway config plan --environment production --detailed-exit-code
```

Expect only the three services under `atmosphere-account` and a clean plan.

A deploy doesn't change these settings. Only applying the plan does. So when a
release changes the TypeScript file:

1. Deploy the code and check that it's live.
2. Run the plan above. It should show only the changes in that release.
3. Run `railway config apply --environment production`, then the plan again. It
   should be clean.

The first release with `/api/health/serving` needs these steps. The plan shows
three changes to `web`: the new healthcheck path, and 30 seconds each for
`overlapSeconds` and `drainingSeconds`. Until they're applied, a deploy can cut
off people who are halfway through logging in.

Older code doesn't have that path, so Railway would refuse to deploy it. Before
going back to an older release, set the `web` healthcheck to
`/api/health/ready`.

These commands and the
[Railway configuration migration](https://docs.railway.com/infrastructure-as-code)
are independent of DNS. The original checkout has an ignored
`.railway/.cac-migration.json` with the old config paths. To reverse that
migration, review and release only this partial's ownership, then run
`railway config migrate undo` from that checkout while the original files are
still supported. A DNS rollback does not require an infrastructure rollback.

## Rehearse the candidate

Keep production on the signing-key rollover release or a descendant. Resolve
[the rollout PR](https://github.com/jobiwanken0bi/atmosphere-account/pull/86)
before merging these changes. Recheck the web digest after integration. Use both
native deployment IDs from the isolated `cutover-rehearsal` environment. The
example client must be registered there with its exact HTTPS callback. Install
Playwright Chromium as for the login E2E.

```sh
site=https://cutover-web-cutover-rehearsal.up.railway.app
login=https://cutover-login-cutover-rehearsal.up.railway.app
deno run --allow-net --allow-env scripts/smoke-railway-cutover.ts \
  --site-origin="$site" --login-origin="$login" \
  --expected-release-id="${WEB_DEPLOYMENT_ID:?}" \
  --expected-login-release-id="${LOGIN_DEPLOYMENT_ID:?}" \
  --expected-artifact-digest="$(deno task release:web-digest)" \
  --expect-empty-directory
node scripts/smoke-railway-login.mjs --site-origin="$site" --login-origin="$login"
```

This rehearsal runs without ingestion workers. Its historical Harbor fixture
uses a reserved `.example` host and no longer qualifies for signup. The explicit
empty-directory check requires the API and UI to agree. Omit that flag when
testing a populated rehearsal. Check real host results separately on both public
domains. The browser test exercises the example login, state binding, handle
entry and cancellation. Use `deno task e2e:login` for the isolated signed
callback and successful OAuth session fixture.

## DNS records

Export the current Porkbun records and check authoritative answers before
editing. Preserve mail, AT Protocol records and both existing Railway
verification TXT records. Confirm the required traffic targets again with
`railway domain status <hostname> --service web --environment production`.

[Railway's certificate guidance](https://station.railway.com/questions/ssl-certificates-for-custom-domains-befo-6e3a6fe0)
explains why these individual names require traffic routing for HTTP validation.
TXT ownership alone cannot finish issuance. If uninterrupted TLS is required,
pause here until a prevalidated endpoint is available. For an authorized change
window, reduce the routing TTL in advance and let the previous TTL expire. Keep
Deno serving both names throughout the transition.

| Type  | Host                           | Target                    |
| ----- | ------------------------------ | ------------------------- |
| ALIAS | apex (`@` or blank in Porkbun) | `kh3rch74.up.railway.app` |
| CNAME | `login`                        | `7ntmvlt9.up.railway.app` |

Change the apex first. Remove both Deno A and AAAA when adding the ALIAS. Wait
for a hostname-valid HTTPS response, the expected Railway release and working
OAuth metadata before replacing the login CNAME. Check DNS including IPv6 and
test with full TLS verification on each name. If issuance stalls, login breaks
or a response points at the wrong release, restore the affected routing records
immediately. Allow for DNS caches during recovery. Keep ownership TXT records
and confirm any CAA policy permits issuance.

## Release and acceptance

The smoke checks default to `deno-deploy` until the cutover. Deploy the
monitoring support first, then test the existing production topology. After both
canonical domains serve Railway, set the repository Actions variable
`SMOKE_PUBLIC_HOSTING=railway` and dispatch Production Smoke. An explicit local
check is:

```sh
SMOKE_EXPECT_ARTIFACT_DIGEST="$(deno task release:web-digest)" \
SMOKE_ALLOWED_APPVIEW_SHAS="$(deno task release:web-changed -- --sha=HEAD --allowed-appview-shas)" \
  deno task smoke:production --public-hosting=railway
```

Railway mode requires direct readiness from one Railway deployment, the exact
web artifact digest, an allowed full native Git SHA, healthy Postgres, a fresh
indexer lease, and a fresh complete inventory. It also verifies direct island
assets on both domains. Deno mode retains its split-provider checks. Use the
default strict checks for cutover acceptance, without the diagnostic
`--no-require-appview` or `--no-proxy-header` flags. DNS propagation can briefly
make scheduled checks report a topology mismatch between the record change and
the hosting-variable switch; compare authoritative DNS and both providers before
treating that mismatch as a serving failure.

Verify both domains' TLS, canonical redirects, public directory/detail pages,
docs, SDK assets, picker rendering, OAuth metadata and JWKS, an anonymous OAuth
start, and an existing saved login session. Confirm that public JWKS match the
pre-cutover keys. Watch web CPU/RAM, response times, errors, and database
connections after traffic moves. Anonymous rendering and metadata checks inside
the existing Railway container passed before DNS changes; edge routing, TLS,
browser hydration, and saved-session continuity still require cutover checks.
In-flight OAuth flows also depend on both providers continuing to use the same
Postgres OAuth-state store, as they do before this cutover.

Hashed Fresh assets already use a one-year immutable browser cache. Public HTML
is revalidated, and private auth responses stay uncached. Railway does not
automatically replace Deno's HTML edge cache; measure public response times
after cutover before adding a CDN or an application cache.

## Rollback

Restore the exported routing records if TLS, auth, or serving checks fail. The
observed pre-cutover targets were:

- Apex A: `69.67.170.170`
- Apex AAAA: `2602:f70f::1`
- Login CNAME: `atmosphere-account.atmospheremoney.deno.net`

Remove the Railway apex ALIAS when restoring A/AAAA. Set
`SMOKE_PUBLIC_HOSTING=deno-deploy` again and rerun Production Smoke. Keep the
Railway database and services running; this rollback changes public routing.

## Runtime follow-up

Use a separate release to move the web runtime and worker to Node.js LTS.
[Fresh's deployment documentation](https://usefresh.dev/docs/deployment) still
uses `deno serve`, so changing a Docker base image alone is insufficient.

A disposable Node 24 LTS prototype can serve the current compiled UI through a
small Deno API adapter. This makes preserving the Preact components and island
assets plausible, but the adapter is an experiment, not the production runtime.
The local Node 24.22.0 probe passed homepage/docs/host rendering, island assets,
SDK delivery, invalid-picker validation, Postgres directory reads, and commit
and rollback through the compiled Postgres adapter. It used a disposable local
Postgres 16 database with a host fixture and no production credentials. This
does not establish production auth or full readiness; the fixture has no live
indexer or inventory worker.

Before choosing it over a framework replacement, validate Postgres reads and
transactions, full OAuth/session flows, DNS security checks, media generation,
streaming and aborted requests, compression, cookies, forwarding headers, and
worker WebSockets. Replace application-owned Deno calls with standard Node/Web
APIs and keep any framework compatibility boundary small and explicit.
