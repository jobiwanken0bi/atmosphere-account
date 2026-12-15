Deno.env.set("ATMOSPHERE_DB_BACKEND", "turso");
Deno.env.set("TURSO_DATABASE_URL", "file:./local.db");
Deno.env.delete("TURSO_AUTH_TOKEN");
Deno.env.delete("NEON_DATABASE_URL");
Deno.env.delete("NEON_DIRECT_DATABASE_URL");

const { syncSeededAccountHosts } = await import("../lib/account-hosts.ts");
const { setAppUserType } = await import("../lib/account-types.ts");
const { withDb } = await import("../lib/db.ts");
const { resetDevHostClaimFixtures } = await import(
  "../lib/dev-host-claim-fixtures.ts"
);

const now = Date.now();

const comparisonAccounts = {
  app: {
    did: "did:plc:localdevfieldnotesapp",
    handle: "field-notes.test",
    displayName: "Field Notes",
  },
  host: {
    did: "did:plc:localdevharborhost",
    handle: "harbor-host.test",
    displayName: "Harbor Host",
  },
} as const;

// Representative UI fixtures only; these are intentionally not production
// inventory figures. The spread makes count formatting, sorting, and card
// density easy to inspect in local development.
const hostAccountCounts = [
  ["bsky.network", 42_356_901],
  ["atproto.brid.gy", 184_230],
  ["pds.wsocial.network", 12_480],
  ["roomy.chat", 6_720],
  ["northsky.social", 3_140],
  ["bookhive.social", 1_860],
  ["selfhosted.social", 742],
  ["eurosky.social", 9_540],
  ["blacksky.community", 28_300],
  ["sprk.so", 76_210],
  ["tangled.org", 4_890],
  ["pckt.cafe", 1_275],
  ["margin.cafe", 2_340],
  ["npmx.social", 915],
  [comparisonAccounts.host.handle, 128],
] as const;

await syncSeededAccountHosts();

await Promise.all([
  setAppUserType({
    ...comparisonAccounts.app,
    bio:
      "The app account for Field Notes. It tests an existing connection to a host.",
    accountType: "project",
  }),
  setAppUserType({
    ...comparisonAccounts.host,
    bio:
      "The operator account for Harbor Host. It manages an account host profile.",
    accountType: "user",
  }),
]);

await withDb(async (c) => {
  // A frozen app identity for the signed host-claim continuation in the dev lab.
  await c.execute({
    sql:
      `INSERT INTO app_listing (id,slug,name,primary_url,product_did,canonical_source,canonical_uri,updated_at,indexed_at)
     SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM app_listing WHERE slug=?)`,
    args: [
      "dev-field-notes",
      "field-notes",
      "Field Notes",
      "https://field-notes.test",
      comparisonAccounts.app.did,
      "dev",
      "urn:dev:field-notes",
      now,
      now,
      "field-notes",
    ],
  });
  for (const [host, accountCount] of hostAccountCounts) {
    await c.execute({
      sql: `
        UPDATE account_host
        SET observed_account_count = ?,
            observed_active_account_count = ?,
            last_active_at = ?,
            last_indexed_account_at = ?,
            updated_at = ?
        WHERE host = ?
      `,
      args: [accountCount, accountCount, now, now, now, host],
    });
  }

  await c.execute({
    sql: `
      INSERT INTO account_host (
        host, display_name, description, signup_status,
        verification_status, source,
        public_intent_status, public_intent_source,
        public_intent_checked_at, public_intent_attempted_at,
        public_intent_evidence_json,
        observed_account_count, observed_active_account_count,
        last_active_at, last_indexed_account_at, last_observed_at,
        created_at, updated_at
      ) VALUES (?, ?, ?, 'open', 'observed', 'observed',
        'detected', 'pds_open_signup', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(host) DO UPDATE SET
        signup_status = excluded.signup_status,
        public_intent_status = excluded.public_intent_status,
        public_intent_source = excluded.public_intent_source,
        public_intent_checked_at = excluded.public_intent_checked_at,
        public_intent_attempted_at = excluded.public_intent_attempted_at,
        public_intent_evidence_json = excluded.public_intent_evidence_json,
        observed_account_count = excluded.observed_account_count,
        observed_active_account_count = excluded.observed_active_account_count,
        last_active_at = excluded.last_active_at,
        last_indexed_account_at = excluded.last_indexed_account_at,
        last_observed_at = excluded.last_observed_at,
        updated_at = excluded.updated_at
    `,
    args: [
      "open-garden.example",
      "open-garden.example",
      "An unclaimed multi-account host detected from its public PDS metadata.",
      now,
      now,
      JSON.stringify({
        availableUserDomains: ["open-garden.example"],
        inviteCodeRequired: false,
      }),
      68,
      68,
      now,
      now,
      now,
      now,
      now,
    ],
  });
});
await resetDevHostClaimFixtures();

console.log(
  "[dev:seed] Refreshed local hosts and host-claim scenarios in local.db.",
);
