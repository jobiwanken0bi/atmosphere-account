# Infrastructure

The public website and login domain use the Railway web service. See
[Public hosting migration](./RAILWAY_PUBLIC_HOSTING.md) for certificates,
deployment checks, monitoring and rollback to the Deno fallback.

- The Fresh server serves the explainer, docs, host directory, account
  management, OAuth metadata, login picker, static SDK assets and APIs.
- The AppView reads and writes Railway Postgres. It manages host profiles,
  claims, developer identities, login environments, exact return URLs, OAuth
  sessions, replay protection, rate limits and trust reviews.
- The Railway worker holds a lease, consumes host profile and service events
  from Jetstream and reads the authoritative records from PDSes.
- The relay inventory job tracks PDSes and host counts. App discovery lives on
  [ATStore](https://atstore.fyi/).

## Changing secrets and keys

Set the same values everywhere the website runs: the Railway web service, and
the Deno fallback while it's kept. They're read at startup, so every change
needs a deploy.

During a deploy, old and new copies of the site run side by side. Most changes
below take two deploys for that reason. The first teaches every copy the new
value, and the second starts using it. "Deploy and wait" means until no old copy
is still running.

`openssl rand -base64 32` makes a new secret or storage key. Keep them all in
the hosting settings and a password manager, never in this repository or a chat.
Previews and test sites get their own.

### `SESSION_SECRET`

Signs the cookies that hold saved accounts and site logins. Until
`OAUTH_STORAGE_KEYS` is set, it also protects the logins stored in the database.

1. Make a new secret.
2. Set `SESSION_SECRET_PREVIOUS` to the new secret and leave `SESSION_SECRET`
   alone. Deploy and wait.
3. Swap them, so `SESSION_SECRET` is the new one and `SESSION_SECRET_PREVIOUS`
   is the old one. Deploy.
4. Check that you're still logged in, and that your accounts are still in the
   picker.
5. After a year, remove the old secret. Site logins last 30 days, but saved
   accounts last a year. Each browser's list moves to the new secret when
   someone opens the picker or the login page.

`SESSION_SECRET_PREVIOUS` can hold more than one, separated by commas.

If the old secret leaked, skip step 2. A few people who log in during the deploy
may lose their saved accounts. While the old secret is still accepted, whoever
has it can add any account to their own picker and get around our request
limits. They can't log in as anyone. Getting in here also takes something from
our database, and apps still ask the account's host. If they may have a copy of
the database too, don't keep the old secret at all. Without it, everyone's saved
accounts are gone and everyone is logged out of this site.

### `OAUTH_STORAGE_KEYS`

Encrypts the logins that account hosts give us, before they reach the database.
It's a list of 32-byte keys, separated by commas. The first one encrypts, and
all of them can read.

To set it for the first time:

1. Make a key, and set `OAUTH_STORAGE_KEYS` to it. Deploy. Logins stored earlier
   still open with `SESSION_SECRET`. Anyone halfway through logging in may have
   to start again.

To change it:

1. Make a new key and add it to the end of the list. Deploy and wait.
2. Move it to the front. Deploy.
3. After 30 days, remove the old key.

If a key is lost or removed early, nobody is logged out, but developers and host
owners have to approve this site at their host again.

### The key hosts know us by (`OAUTH_*`)

Hosts read its public half from `/oauth/client-jwks.json`. A login only works
with the key it was made with, so the old key stays until those logins are over.
Until the next key is set, this one signs login links too.
[AT Protocol OAuth specification](https://atproto.com/specs/oauth)

1. Run `deno task gen:oauth-key` and keep the three `OAUTH_*` lines.
2. Set `OAUTH_PUBLIC_JWK` to `{"keys":[<old public JWK>,<new public JWK>]}`.
   Each one needs its `kid`. Deploy.
3. Check that `/oauth/client-jwks.json` and `/oauth/jwks.json` list both keys,
   on the site and on the login domain. Then wait an hour. Our copy is cached
   for five minutes, and hosts and apps can keep theirs for longer.
4. Move the values of `OAUTH_PRIVATE_JWK` and `OAUTH_KID` to
   `OAUTH_PREVIOUS_PRIVATE_JWK` and `OAUTH_PREVIOUS_KID`, and put the new key in
   their place. Deploy all four together. Anyone halfway through logging in may
   have to start again.
5. Log in here and to an app with a test account.
6. After 30 days, set `OAUTH_PUBLIC_JWK` to only the new public key and remove
   the two `OAUTH_PREVIOUS_*` values. Anyone still using the old key logs in
   again.

To undo step 4, put the old key back in `OAUTH_PRIVATE_JWK` and `OAUTH_KID`, and
remove the two `OAUTH_PREVIOUS_*` values.

If the old key leaked, don't keep it. Replace the public key, the private key
and `OAUTH_KID` in one deploy, with nothing in `OAUTH_PREVIOUS_*`. Logins can
fail for a few minutes while hosts fetch the new key, and everyone logged in to
this site has to log in again the next time it needs their host.

### The key for login links (`LOGIN_SELECTION_*`)

Signs the links that tell an app which account was chosen. Apps read its public
half from `/oauth/jwks.json`, and refuse every login signed with a key they
can't find there. It's only used once all three values are set.

1. Run `deno task gen:oauth-key --login-links`.
2. Publish the public half first. The first time, that's
   `LOGIN_SELECTION_PUBLIC_JWK` on its own. After that, it's
   `{"keys":[<old public JWK>,<new public JWK>]}`. Deploy.
3. Check that `/oauth/jwks.json` lists the new key, on the site and on the login
   domain. Then wait an hour.
4. Set `LOGIN_SELECTION_PRIVATE_JWK` and `LOGIN_SELECTION_KID` together. Deploy,
   and log in to an app.
5. A day later, set `LOGIN_SELECTION_PUBLIC_JWK` to only the new public key.
   Links last two minutes, so nothing needs the old one.

A copy of the site whose keys don't match the ones it publishes never starts
serving, so a mix-up here can't fail every login (see
[Health Checks](#health-checks)).

If the old key leaked, change all three in one deploy and don't publish the old
one. Apps can refuse logins for a few minutes until they fetch the new key.

### Everything else

- `REPORT_IP_SECRET`: change it whenever you like. Request limits start counting
  again. It falls back to `SESSION_SECRET`, so the same happens when that
  changes.
- `HOST_CLAIM_EVIDENCE_SECRET`: leave it alone unless it leaks. It's how we
  recognize the mailbox that proved a host claim. After a change we can't warn
  that mailbox when someone else tries to recover the host, and links in emails
  already sent stop working.
- `COMAIL_API_KEY` and `DERIVED_MEDIA_S3_*`: make a new one at the service, set
  it here, deploy, and then delete the old one there.

## Provider Direction

Atmosphere Account operates hosted sign-in, developer registration and the host
directory. Visitors go directly to [ATStore](https://atstore.fyi/) for app
discovery. Neither the picker nor the AppView calls ATStore.

Recommended target:

- **Public web and login:** the existing Railway web service serves the full
  Fresh app under the existing public domains. Deno Deploy remains a temporary
  fallback during the hosting move, with its appview proxy configuration intact.
- **Appview runtime:** Railway. DB-backed routes for hosts, login state,
  developer registration, admin jobs, and account surfaces should run in Railway
  when they need direct database access. This lets Postgres traffic stay on
  Railway private networking.
- **Primary database:** Railway Postgres. The appview is write-concurrent,
  relational, query-heavy, and shares operational locality with the always-on
  indexer and backfill/admin jobs.
- **Indexer worker:** Railway. The worker should stay separate from the
  web/appview service because it holds a long-lived Jetstream WebSocket and
  performs remote PDS fetches. Railway now replaces the old Fly worker for this
  always-on process.
- **Object/media storage:** AT Protocol blobs stay canonical on the user's PDS.
  Avatar/icon display should prefer Bluesky's CDN when a DID/CID pair is
  available. Add S3/R2/Railway object storage only for generated or non-protocol
  media such as OG images, screenshots, or expensive derived assets.
  `profile.og_jpeg` should be the exception, not the pattern.
- **Cache/rate-limit layer:** add Redis/Valkey only when hosted login traffic
  grows beyond DB-backed sessions and signed stateless selection tokens. Good
  candidates: rate limits, token replay guards, short-lived host metadata and
  popular host pages.

Railway migration state lives in [RAILWAY_MIGRATION.md](./RAILWAY_MIGRATION.md).

The owner has confirmed Railway as the public web hosting target. Use the linked
cutover runbook before changing DNS; the monitoring topology must switch with
the public domains.

Why Railway Postgres now:

- Login identities, client environments, host claims and approvals use
  relational ownership checks.
- Hosted sign-in can create bursty request traffic from many third-party apps.
  Postgres plus pooled connections is a better fit than request-time SQLite
  migrations and raw FTS tables.
- Keeping the appview runtime, indexer, jobs, and database in one Railway
  project gives us private service networking and one operational control plane.
- The codebase needs a real migration history rather than lazy additive schema
  bootstrapping in `lib/db.ts`.

## Auth And Off-Protocol Control Plane

`login.atmosphereaccount.com` should feel like an edge-native sign-in surface,
but the edge is not the authority for Login with Atmosphere. Deno Deploy owns
the fast public experience: the picker shell, SDK assets, public metadata, JWKS,
and safe cached reads. Railway owns the durable decisions that must be
consistent across every request.

Durable auth/control-plane state stays in Railway Postgres:

- registered developer apps and app identity shown in the picker
- exact allowed return URI policy
- development, unverified, trusted, and blocked app states
- selection-token replay protection
- durable rate-limit buckets for high-risk login flows
- OAuth/session state, admin review state, and audit-friendly timestamps

These tables are logically separate from indexed AT Protocol records even while
they share the same Railway Postgres service. The indexed appview read model can
be rebuilt from protocol records and backfills. The control plane cannot be
treated that way.

A used selection token is refused everywhere at once, and so is a token check
for an app that was just blocked or lost a return URI. The picker keeps its own
copy of each app, so a change reaches it a little later:

- At once on the copy of the site that handled the change.
- Within 30 seconds on any other copy, or after a change made directly in the
  database.
- Within 10 minutes when the database goes down right after the change.
  Restarting the site clears every copy.

Current implementation note: DB-backed login routes should execute in the
Railway appview/API runtime or be proxied there from Deno. Deno should not
become a permanent public-TCP Postgres client just because the login page is
Deno-facing.

If the control plane outgrows the shared database, split it by schema first
(`auth.*` or `control_plane.*`) or into a second Railway Postgres service. Add
Redis/Valkey only for high-volume ephemeral concerns such as rate limits,
short-lived replay guards, or safe app metadata cache entries. Do not move the
authoritative trust, return URI, or connection records to an eventually
consistent edge cache.

Why not switch by env var only:

- The current query layer uses libSQL result shapes, `?` placeholders,
  SQLite-specific upserts, SQLite FTS5, `AUTOINCREMENT`, and request-time schema
  creation. A direct `DATABASE_URL=postgres://...` change would fail or produce
  subtle result-shape bugs.
- The safe migration is staged: schema parity, DB adapter, backfill/copy, smoke
  tests, read/write cutover, then Turso/Neon variable retirement.

## Railway Postgres Cutover

The generic Postgres runtime uses:

```sh
ATMOSPHERE_DB_BACKEND=postgres
POSTGRES_DATABASE_URL=${{Postgres.DATABASE_URL}}
POSTGRES_SSL_MODE=disable
```

Inside Railway, `${{Postgres.DATABASE_URL}}` resolves to the private database
connection string. Local operator scripts may use Railway's public database URL
temporarily for migration and copy tasks, but that is not the desired permanent
web runtime shape.

Postgres runtime tasks:

```sh
# Apply sql/neon/001_initial.sql to a generic Postgres database.
deno task db:migrate:postgres

# Dry-run Neon -> Railway Postgres copy.
deno task db:copy:postgres

# Copy rows into Railway Postgres. Use --reset only during an intentional
# cutover/backfill window.
deno task db:copy:postgres -- --write --reset

# Exercise route-shaped reads against Railway Postgres.
ATMOSPHERE_DB_BACKEND=postgres deno task db:smoke -- --backend=postgres
```

Routine source-linked Railway releases do not depend on an operator running the
first command manually. The root `railway.json` runs `db:prepare:postgres` as a
blocking pre-deploy gate for both the web/appview and indexer images. That one
task applies the schema and then synchronizes curated host seeds. The generic
Postgres runner acquires a transaction-scoped advisory lock before any DDL, so
concurrent service deploys serialize safely and either service can migrate
first. A failed migration or seed sync prevents the new deployment from
starting. The advisory lock is injected only by the Postgres runner; the shared
SQL file and Neon migration behavior remain unchanged.

An unchanged schema file is skipped, so ordinary deploys lock no tables. When it
has changed, the runner waits at most two seconds for each table, because logins
queue behind it while it waits, and tries five times before failing the deploy.
To run an unchanged file again, first delete the `schema:` rows from
`schema_migration`.

Each copy of the site holds up to 20 connections. Set `POSTGRES_POOL_MAX` to
change that, and count two copies per service, since deploys overlap.

Cutover acceptance checks:

- Railway Postgres contains the copied appview rows.
- Railway indexer owns a fresh `worker_lease` heartbeat and writes to Railway
  Postgres.
- `/hosts`, host detail pages, login app registration, and account surfaces pass
  route-shaped smoke checks against the Postgres backend.
- The Deno fallback calls the Railway AppView API. Avoid a permanent Deno Deploy
  to Railway public database connection.
- Neon and Turso env vars are removed only after the production web/appview
  runtime has been verified on Railway Postgres through one release window.

## Deno Web Shell + Railway Appview Mode

Set this on Deno Deploy when keeping Deno as the public web shell:

```sh
ATMOSPHERE_APPVIEW_URL=https://web-production-001c9.up.railway.app
APPVIEW_FETCH_TIMEOUT_MS=5000
```

With this set, public app/host list pages read from Railway appview JSON
endpoints instead of querying a local Deno-side database. `/api/health/ready`
also proxies Railway appview readiness so production health reflects the
Postgres-backed appview and fresh indexer lease.

Railway's HTTP service is the appview/API service, even if the Railway UI still
labels it `web`. Deno remains the public website, docs, static SDK, and hosted
picker. Detail pages and authenticated write flows should be moved behind the
appview API in later slices before Neon and Turso variables are fully removed
from the Deno app.

Run `deno task smoke:production` after Deno or Railway appview deploys. It runs
`smoke:public-shell` for production liveness/readiness, OAuth metadata, JWKS,
core HTML pages, and standalone SDK assets. The public shell health response and
proxied appview readiness response must both expose `release.runtime`; this
catches stale appview deployments where the Deno shell is current but Railway is
still serving an older server bundle. For exact release drift detection, Vite
embeds one canonical SHA-256 digest of the production web inputs selected by
`railway.web.json` in both builds. Railway also reports its native full
`RAILWAY_GIT_COMMIT_SHA`; Deno Deploy may not report a Git SHA but does report
its immutable build ID. Run:

```sh
SMOKE_EXPECT_ARTIFACT_DIGEST="$(deno task release:web-digest)" \
SMOKE_ALLOWED_APPVIEW_SHAS="$(deno task release:web-changed -- --sha=HEAD --allowed-appview-shas)" \
  deno task smoke:production
```

The public-shell smoke requires both layers to report that exact full artifact
digest. It independently requires Railway's full native Git SHA to be in the
safe first-parent window. The smoke also runs `smoke:picker-assets` because the
hosted picker is Deno-facing while Fresh-generated island chunks may come from
the appview bundle proxy. The picker smoke checks HTML, CSS, static scripts, and
generated `/assets` imports on both `login.atmosphereaccount.com` and
`atmosphereaccount.com`.

GitHub Actions runs the cheap `smoke:readiness` check hourly and the complete
`smoke:production` suite after successful `main` CI, daily, and on manual
dispatch. Readiness requires the authoritative artifact digest, a healthy
Postgres connection, a fresh indexer lease, and a fresh complete inventory. Both
providers must serve the checked-out source digest. Railway may report any
commit in the inclusive first-parent sequence from the latest commit matching
`railway.web.json`'s watch patterns through that source commit. Every later
commit in that set has equivalent web inputs, so it safely covers both a skipped
worker-only build and Railway's manual **Deploy Latest Commit** action. A commit
before the web-changing boundary or outside that first-parent ancestry is never
accepted. This avoids unrelated Railway rebuilds and hourly full-asset downloads
while retaining a full daily regression check. Manual dispatch is observational:
it recomputes the digest and allowed ancestry from the checked-out source rather
than accepting caller-supplied release identity.

The dedicated `PDS Inventory Watchdog` workflow makes one additional request per
day at 08:30 UTC, about five minutes after the Railway inventory run's 08:25:15
deadline and hard-exit boundary. It does not accept the general 42-hour
freshness flag as proof of today's run. The latest attempt must have started in
the target 08:17 UTC run window, succeeded completely, and match the
authoritative complete-scan timestamp and metadata. The workflow uses its GitHub
Actions creation time so a queued job or rerun remains attached to the same UTC
run across date boundaries. Missing, running, failed, partial, and inconsistent
attempts open or update the `PDS inventory daily run is failing` issue with
outcome-specific action. Only matching completion evidence closes that alert.
Operators can recheck a date explicitly:

```sh
deno task pds-inventory:watchdog -- --target-date-utc=2026-08-13
```

Railway source builds use service-specific config-as-code files. In production,
set `web` to `/railway.web.json`, `indexer` to `/railway.indexer.json`, and
`pds-inventory` to `/railway.inventory.json` under each service's Settings →
Railway Config File Path. Their checked-in watch patterns isolate web-only,
indexer-only, and daily-inventory deploys. The inventory file intentionally does
not own its live start command or cron schedule; preserve those service
overrides and verify them after changing the config file path.

The appview readiness payload includes `pdsInventory`. Only a successful scan
that reached the relay's final page satisfies freshness. The inventory cron has
an eight-minute overall deadline, a renewable database lease to suppress
overlap, bounded retry/backoff for transient write contention, and structured
completion/failure telemetry. It closes the database pool on every normal exit;
a final hard-exit guard prevents a stuck handle from occupying the next Railway
cron slot. After a complete scan it runs bounded seed/profile maintenance and
public-intent enrichment. A failed or partial scan remains visible as the latest
attempt but cannot refresh the 42-hour heartbeat.

## Neon Migration Track

This section is retained for historical comparison and rollback experiments.
Neon is no longer the target primary appview database.

The first Postgres baseline lives at:

```sh
sql/neon/001_initial.sql
```

Apply it to a Neon database with a direct connection string, not a pooled
string, only when running a Neon comparison branch:

```sh
deno task db:migrate:neon
```

Use the pooled connection string for web requests and short-lived app work. Use
the direct connection string for migrations, dumps/restores, and long-running
administrative tasks.

Migration tooling now exists for the first safe Neon slice:

```sh
# Apply sql/neon/001_initial.sql to Neon.
deno task db:migrate:neon

# Dry-run the Turso -> Neon copy plan.
deno task db:backfill:neon

# Copy Turso rows into Neon. Use --reset only on a disposable Neon branch.
deno task db:backfill:neon -- --write
deno task db:backfill:neon -- --write --reset

# Compare Turso and Neon counts/primary-key sets.
deno task db:diff:neon

# Exercise route-shaped reads against Turso and Neon.
deno task db:smoke
deno task db:smoke -- --backend=neon
```

These tasks require `NEON_DIRECT_DATABASE_URL` or `NEON_DATABASE_URL`.

Runtime backend selection is controlled with
`ATMOSPHERE_DB_BACKEND=turso|neon|postgres`. In production Railway services, set
`ATMOSPHERE_DB_BACKEND=postgres`. Set `ATMOSPHERE_DB_BACKEND=turso` explicitly
when you need to inspect the legacy Turso database.

The Neon migration scripts load `.env` automatically and preserve already
exported shell variables. This lets an operator keep Turso credentials in `.env`
while exporting a temporary Neon branch URL in the terminal. If a dry-run
reports every Turso table as `0 rows ready`, check that `TURSO_DATABASE_URL` and
`TURSO_AUTH_TOKEN` are present in `.env` or exported in the shell; the scripts
now refuse to use the implicit `file:./local.db` fallback for backfill/diff.

Historical Neon cutover sequence:

1. Provision Neon project in the same broad region as the web and worker
   traffic, likely US East while the worker is in `iad`.
2. Apply `sql/neon/001_initial.sql` to a Neon branch with
   `deno task db:migrate:neon`.
3. Use the Neon compatibility client in `lib/neon.ts` for migration scripts. A
   full runtime cutover still needs conversion of SQLite-specific query paths
   before `withDb` can point at Neon.
4. Convert SQLite-only SQL as it is encountered:
   - `?` placeholders to adapter-managed Postgres parameters.
   - `INSERT OR REPLACE` to `INSERT ... ON CONFLICT ... DO UPDATE`.
   - `profile_fts MATCH` to `search_vector @@ plainto_tsquery(...)` or trigram
     search.
   - `last_insert_rowid()` to `RETURNING id`.
5. Backfill from Turso into Neon with `deno task db:backfill:neon -- --write`,
   preserving primary keys and AT URIs.
6. Compare row counts and primary-key sets with `deno task db:diff:neon`, then
   run the Jetstream worker in dual-write mode and compare aggregates, cursor
   movement, and sample host detail pages.
7. Flip reads for low-risk admin/status surfaces first, then `/hosts`, then
   login/session paths.
8. Flip writes after the login picker and OAuth state tests pass against Neon.
9. Keep Turso read-only for rollback through one full release window.

Acceptance checks before any Postgres production cutover:

- `/signin`, `https://login.atmosphereaccount.com/login/select`, and
  selection-token verification pass end to end.
- Host profiles, owner controls and login environments match the source data.
- Legacy app URLs redirect to ATStore and old directory APIs return 410.
- Jetstream cursor, host records and worker lease advance under Postgres.
- Migration is run explicitly during deploy; request-time migrations are off in
  hosted production.
- Backups/restore are tested from a disposable branch or copy before the
  production switch.

## Current Architecture Findings

Strengths:

- The public shell, appview/API runtime, and indexer worker are already separate
  deployable units.
- The worker fetches authoritative records from PDSes instead of trusting only
  relay event payloads.
- Worker leasing prevents duplicate long-lived consumers.

Risks to address while operating on Postgres:

- `lib/db.ts` contains schema, migrations, runtime connection logic, and health
  checks in one file. Split schema migrations from runtime clients.
- Lazy request migrations should stay local-only. Production deploys should run
  explicit migrations.
- Heavy one-shot backfills, including OG JPEG generation, should run from
  Railway/local CLI tasks such as `deno task backfill:og-jpegs`, not from Deno
  Deploy. Hosted web has an emergency override env var, but the safe default is
  to keep billable web CPU for user requests.
- Hosted web logs slow requests by path only, with query strings omitted so
  OAuth and login parameters do not leak. Set `LOG_SLOW_REQUESTS=false` to
  disable it or `SLOW_REQUEST_LOG_MS=1500` to tune the threshold.
- The picker's rate limits are in memory, so each copy of the site counts for
  itself. The same goes for the flood limit on selection-token checks. Only
  checks that fail, and starting a login or a sign-up, use DB-backed
  fixed-window limits with salted bucket keys. Those fall back to memory when
  the DB is unavailable, so login does not go fully dark.
- One address can load 300 pages at once and 30 a second after that. Anything
  over is refused before a page is drawn, so one computer can't slow login down
  for everyone. A flood from thousands of addresses needs something in front of
  Railway.
- Admin pages and APIs want a login from the last 12 hours. "Log Out on All
  Devices" on `/account` ends every login an account has here.
- Browser-readable selection-token verification responses are CORS-bound to the
  registered app return origin. Preflight stays permissive enough for browsers
  to reach the endpoint, but actual JSON responses only expose themselves to
  exact registered callbacks or loopback-only local dev apps.
- OAuth state and app sessions are DB-backed. That is fine on Postgres, but
  high-volume hosted login may eventually need Redis for hot ephemeral state and
  replay guards.
- Large generated/non-protocol media should move to object storage instead of
  the relational DB. PDS blobs should remain PDS-owned and CDN-served where
  possible.

## Media Policy

Atmosphere Account should not become a general-purpose blob mirror for protocol
media.

- **Canonical source:** user-uploaded AT Protocol media lives on the user's PDS
  and is referenced by DID/CID in records.
- **Avatar-style display path:** profile avatars and app/account icons that are
  already DID/CID blobs should use Bluesky's CDN helper in `lib/avatar.ts`. This
  keeps hot UI paths off our web server without duplicating storage.
- **PDS proxy path:** banners, screenshots, SVG icons with access checks, and
  other non-avatar blob views can keep using narrow proxy routes that validate
  type, size, ownership, and cache headers.
- **Object storage path:** S3/R2/Railway object storage is reserved for
  generated or non-protocol assets such as OG images, screenshots we create, or
  future expensive derived media. Do not mirror every ATProto blob into
  Atmosphere-owned object storage unless we have a concrete reliability,
  control, or cost reason.

### Derived-media cache rollout

The web service can use a private S3-compatible bucket as a fail-open cache for
verified derived variants. Canonical AT Protocol media remains on its PDS. The
web service receives the bucket credentials; Deno receives only the exact public
virtual-host origin in `DERIVED_MEDIA_REDIRECT_ORIGINS`. Never copy bucket
credentials to Deno.

In-page profile banners are verified against their AT Protocol CID and resized
to a bounded 1600px WebP before storage. If image processing is unavailable, the
verified canonical banner is served from the request path but is not written to
the derived cache. Full-resolution PDS originals must not be mirrored under
derived keys.

1. Configure the web service with the six `DERIVED_MEDIA_S3_*` values in
   `.env.example`. Keep the bucket private.
2. Configure Deno with the bucket's exact public HTTPS origin, for example
   `https://<bucket>.t3.storageapi.dev`, in `DERIVED_MEDIA_REDIRECT_ORIGINS`.
3. Deploy and confirm miss paths still serve the PDS/DB response, while a
   subsequent request receives a signed 302 to that exact origin.
4. Copy existing database OG images without deleting the source:

   ```sh
   deno task backfill:derived-media
   ```

5. Inspect the structured totals and sample signed objects. Only then may the
   database copies be removed:

   ```sh
   deno task backfill:derived-media --purge-source
   ```

The purge path downloads and hashes the exact stored object before a guarded
database update. It exits non-zero on any failed copy. Removing or disabling the
bucket configuration is a safe rollback: request paths simply use the canonical
source again. Do not purge before the new code and bucket settings are live and
verified.

## Operational Commands

Run schema bootstrap explicitly before deploys and after additive DB changes:

```sh
deno task db:migrate
```

Run cleanup for expired OAuth flow state, app sessions, Login with Atmosphere
replay keys, and stale worker leases. A host's permission is kept while its
account is logged in somewhere, and deleted once no login is left. The daily
inventory job runs the same cleanup:

```sh
deno task db:maintain
```

New OAuth login attempts also prune up to 1,000 expired flow-state rows once per
minute per runtime, or once per second while there are more. This keeps
abandoned attempts from accumulating between maintenance runs, along with
expired logins and any permission they leave behind. Active flows and logins are
preserved. The expiry index already exists, so this change needs no schema
migration.

For a large existing OAuth-state backlog on Postgres, run
`scripts/prune-expired-oauth-state.sql` through `psql` with autocommit enabled.
It commits batches of at most 1,000 expired rows, stops after 250 batches, and
runs ordinary `VACUUM (ANALYZE)` afterward. Its timeouts limit lock waits and
execution time. If a timeout stops the script, earlier batches stay committed;
rerun it to finish cleanup and vacuum. Rerun if its final count still shows
expired rows. Ordinary vacuum makes deleted space reusable; container memory can
remain elevated until the OS reclaims filesystem cache.

### App discovery retirement

Run the existing Postgres migration before serving the updated web and AppView
builds. Migration `002_login_profile` copies unambiguous owner-bound identities
once and carries over safety restrictions. Inspect unlinked environments in
Developer settings. Keep old listing and approval rows for rollback, outstanding
publication proofs and historical host connections. A rollback to old binaries
cannot read newly created login identities, so preserve the new tables.

The worker subscribes only to host service and profile records. Stop any
independent catalog backfill, ranking or job-drain schedules before deploying
the worker. Fresh installs omit catalog ingestion, review and ranking tables.
Existing tables remain in the original database and are excluded from
active-table copies. Retain a full database backup for historical records. Old
public links redirect to the ATStore homepage without passing query strings or
fragments. Catalog endpoints return HTTP 410. Login uses owner-bound records,
exact return URLs and the existing trust review.

Backfill generated OG JPEG cache outside the hosted web process:

```sh
deno task backfill:og-jpegs
deno task backfill:og-jpegs -- --limit=50
```

## PDS Inventory

PDS discovery uses the relay-level `com.atproto.sync.listHosts` inventory by
default:

```sh
deno task pds:index -- --dry-run
deno task pds:index
```

A full scan uses pages of up to 1,000 PDS instances and writes them to
`pds_instance` in batches. The relay already supplies an account count for each
PDS, so routine host inventory does not enumerate or permanently store every
account DID. All `*.host.bsky.network` mushroom instances map to the single
public `bsky.network` account host; known provider endpoints such as
`blacksky.app` and `tngl.sh` similarly map to their friendly provider records.
Independent PDS instances remain in the raw inventory, including their current
relay status and last-active time. The append-only status history writes only
the initial state and subsequent transitions (including `not_seen` after a
complete scan), rather than duplicating every host on every scan. Their
relay-supplied DID counts make the directory sortable without storing the
individual account DIDs.

The public host directory is a curated projection, not a dump of that relay
inventory. A grouped host is public only when it is recently relay-active or
passes a current reachability check and also has an intentional-publication
signal: a claimed or verified profile, a seed maintained by Atmosphere, a safe
public HTTPS signup URL, or conservative PDS metadata. A self-published
Atmosphere host service record can enrich stored profile data, but does not by
itself establish domain authority or directory eligibility. The scheduled
inventory job also enriches a bounded batch of stale, active multi-account PDSes
through the standard `describeServer` endpoint. Open registration is an
independent public-intent signal. Invite-based registration requires either
published operator contact and policy metadata or an explicit same-origin signup
link on the PDS landing page, such as Tranquil's “Join This Server” action.
These detected providers can appear before they are claimed, while claiming
remains the way an operator customizes and controls the profile. One-user and
observed-only PDSes remain private. Detection is refreshed daily, expires from
public eligibility after seven days without a successful check, and can be
skipped or bounded with `--skip-enrichment` and `--enrichment-limit=N`.

Claimed and verified hosts retain a 72-hour grace period after their last active
relay observation so a temporary outage does not make their directory page flap.
The normal activity window is 48 hours. The default public sort is total
observed accounts, then claimed/verified status, then name. The directory does
not repeat an “Active” badge on every listing; only exceptional temporary
unavailability is surfaced.

The Create Account picker applies a narrower projection again: a host must pass
the public reachability policy, be claimed, verified, or seeded, accept open or
invite-based signup, and publish a safe HTTPS signup URL. Signup and invite-code
entry remain entirely on the host's page.

Partial scans update only the raw inventory; public account-host totals,
last-active aggregation, and `not_seen` reconciliation change only after a
complete scan. Complete scans also refuse an empty result or an unexpected drop
of more than 5% in the PDS instance count. After verifying a legitimate large
removal, an operator can rerun with `--allow-large-drop`.

Run this as a short scheduled job, initially daily. It does not belong in the
always-on Jetstream process. The Jetstream worker subscribes only to host
service and profile records.

The previous PLC export walker and per-DID discovery tables were removed after
the relay inventory completed successfully in production. A complete PLC history
walk scales with account operations rather than PDS instances and is materially
more expensive in network, database, and execution time.

## Health Checks

- `GET /api/health` is a cheap liveness check. It does not touch the DB.
- `GET /api/health/ready` checks DB connectivity and the login keys, and reports
  the current Jetstream worker lease heartbeat and complete PDS-inventory
  freshness. Use it for monitors.
- `GET /api/health/serving` is Railway's healthcheck. It fails until this copy
  has been ready once, then succeeds for as long as the copy runs. Railway
  [keeps asking](https://docs.railway.com/deployments/healthchecks) after a
  deploy and restarts a copy that fails, and restarting every copy during a
  database outage would only make the outage longer.

The login check runs once per process. It signs with the real keys and checks
the result against the ones we publish. When it fails, `login.error` in the
readiness response and the log name the reason:

- `login_secrets_invalid`: `SESSION_SECRET` or `OAUTH_STORAGE_KEYS` is missing
  or malformed.
- `oauth_key_invalid`: the `OAUTH_*` values are missing or don't belong
  together.
- `oauth_previous_key_invalid`: only one `OAUTH_PREVIOUS_*` value is set, or
  they don't belong to an older key that's still published.
- `login_selection_key_incomplete`: `LOGIN_SELECTION_PRIVATE_JWK` or
  `LOGIN_SELECTION_KID` is set without the other two values.
- `login_selection_key_invalid`: the `LOGIN_SELECTION_*` values don't belong
  together.

The readiness endpoint returns a failure status when the database/web/login
serving boundary is unavailable. A missing/stale indexer lease or complete PDS
inventory sets `degraded: true` while retaining HTTP success, so a background
feed outage cannot block or roll back a web repair deploy. The hourly
`smoke:readiness` verifier fails on any degradation and opens the operational
alert.

The daily inventory watchdog independently checks the specific scheduled run;
this closes the gap where yesterday's complete scan is still fresh even though
today's cron never started or failed before completion.

`GET /api/health` remains the cheapest process liveness endpoint.

## Worker Coordination

The Jetstream worker uses the `worker_lease` table to keep one active consumer:

- Lease name: `jetstream-indexer`
- TTL: 45 seconds
- Renewal interval: 15 seconds

This protects the relay, PDSes, and Turso from accidental duplicate consumers
during deploy overlap or manual scale-up. Event handling remains idempotent, so
replays after a crash are safe.

## Deployment Notes

The Fly worker deploy runs `scripts/migrate-db.ts` as a release command before
starting the worker. The runtime command must include `--node-modules-dir=auto`;
`fly.indexer.toml` intentionally repeats that flag because process commands
override the Dockerfile `CMD`.

Hosted environments must set:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN` for remote Turso URLs
- `SESSION_SECRET`
- `OAUTH_PRIVATE_JWK`, `OAUTH_PUBLIC_JWK` and `OAUTH_KID`

On a deploy, Railway runs the old and new copies of the site together for 30
seconds, then asks the old one to stop. It finishes the requests it has, for up
to 20 seconds, and exits.

To offer initial host verification through the contact mailbox published by an
exact PDS host, set all three optional delivery values plus a stable evidence
key:

- `COMAIL_API_KEY`
- `COMAIL_SENDER_DID`
- `HOST_CLAIM_EMAIL_FROM`
- `HOST_CLAIM_EVIDENCE_SECRET` (a required, separate, stable HMAC key so
  session-key rotation does not invalidate evidence matching)

If any value is absent, DNS verification remains available and the email method
is shown as temporarily unavailable. Never reuse a user-supplied or
directory-configured service endpoint for this check: contact discovery is
restricted to `https://<exact-host>/xrpc/com.atproto.server.describeServer`.

Production host claims use either a live, bidirectionally verified AT Protocol
identity whose bidirectionally verified handle exactly matches the host, or a
temporary, account-bound DNS TXT challenge. An unclaimed host may also use a
short-lived link sent through the optional provider to the contact mailbox
freshly published by that exact PDS. Manager changes and recovery always use
DNS; email cannot overwrite an existing claim. Explicit local `.test` fixtures
keep their development-only bypass for visual and integration testing.

The app intentionally refuses local DB and weak session-secret fallbacks in
hosted runtimes.
