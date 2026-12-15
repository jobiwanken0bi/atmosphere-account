import {
  NEON_APP_TABLES,
  NEON_TABLES_WITH_FOREIGN_KEYS,
} from "./neon-migration.ts";

Deno.test("NEON_APP_TABLES tracks app tables from the Postgres baseline schema", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  const schemaTables = [
    ...schema.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z_]+)/g),
  ].map((match) => match[1])
    .filter((table) => table !== "schema_migration")
    .sort();

  assertStringArrayEquals([...NEON_APP_TABLES].sort(), schemaTables);
});

Deno.test("new databases do not create retired passkey tables", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  for (
    const table of [
      "passkey_account",
      "passkey_credential",
      "passkey_ceremony",
    ]
  ) {
    if (
      schema.includes(table) ||
      NEON_APP_TABLES.some((active) => active === table)
    ) {
      throw new Error(`Retired passkey table is still active: ${table}`);
    }
  }
});

Deno.test("Postgres baseline removes legacy per-DID PDS discovery tables", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  for (const table of ["pds_host_account", "pds_discovery_cursor"]) {
    if (!schema.includes(`DROP TABLE IF EXISTS ${table}`)) {
      throw new Error(`Expected baseline schema to drop ${table}`);
    }
  }
});

Deno.test("Postgres baseline adds the verified preferred account host field", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  if (
    !schema.includes(
      "ADD COLUMN IF NOT EXISTS preferred_account_host text",
    )
  ) {
    throw new Error(
      "Expected the login_app preferred account host migration to be additive",
    );
  }
});

Deno.test("Postgres migration replaces cross-collection update rkey uniqueness", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  const drop = schema.indexOf(
    "DROP INDEX IF EXISTS profile_update_project_rkey",
  );
  const replacement = schema.indexOf(
    "CREATE INDEX IF NOT EXISTS profile_update_project_rkey_lookup",
  );
  if (drop < 0 || replacement < 0 || drop >= replacement) {
    throw new Error(
      "Postgres must drop legacy profile-update rkey uniqueness before creating the collection-safe lookup index",
    );
  }
});

Deno.test("Standard.site publication bindings are app- and URL-stable", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  const table = schema.match(
    /CREATE TABLE IF NOT EXISTS app_standard_site_publication\s*\(([\s\S]*?)\);/i,
  )?.[1] ?? "";
  if (
    !/PRIMARY KEY \(app_listing_id, publication_url\)/i.test(table) ||
    !/publication_uri text NOT NULL UNIQUE/i.test(table)
  ) {
    throw new Error(
      "Standard.site bindings must select one unique publication per app URL",
    );
  }
});

Deno.test("relay inventory sequence columns are widened on existing Postgres databases", async () => {
  const postgres = await Deno.readTextFile("sql/neon/001_initial.sql");
  const sqlite = await Deno.readTextFile(new URL("./db.ts", import.meta.url));
  for (const table of ["pds_instance", "pds_instance_status_history"]) {
    if (
      !postgres.includes(
        `ALTER TABLE ${table}\n  ALTER COLUMN relay_seq TYPE bigint USING relay_seq::bigint`,
      )
    ) {
      throw new Error(
        `Expected additive bigint promotion for ${table}.relay_seq`,
      );
    }
    const sqliteTable = sqlite.match(
      new RegExp(
        `CREATE TABLE IF NOT EXISTS ${table}\\s*\\(([\\s\\S]*?)\\)`,
        "i",
      ),
    )?.[1] ?? "";
    if (!/relay_seq INTEGER/i.test(sqliteTable)) {
      throw new Error(
        `${table}.relay_seq must retain SQLite's signed 64-bit INTEGER type`,
      );
    }
  }
});

Deno.test("Postgres baseline links login environments to one stable app profile", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  for (
    const column of [
      "app_did text",
      "app_profile_uri text",
      "link_status text NOT NULL DEFAULT 'relink_required'",
      "profile_identity_fingerprint text",
      "profile_identity_updated_at bigint",
      "review_revision text",
      "environment_revision text",
    ]
  ) {
    if (!schema.includes(`ADD COLUMN IF NOT EXISTS ${column}`)) {
      throw new Error(`Expected additive login_app ${column} migration`);
    }
  }
  if (!schema.includes("SELECT COUNT(*)") || !schema.includes(") = 1;")) {
    throw new Error(
      "Legacy login environments must auto-link only to one unambiguous app profile",
    );
  }
  if (
    !schema.includes(
      "WHERE COALESCE(environment_revision, '') = ''",
    )
  ) {
    throw new Error(
      "Expected existing login environments to receive owner-edit revisions",
    );
  }
});

Deno.test("Postgres baseline adds app hero fallback media", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  if (!schema.includes("ADD COLUMN IF NOT EXISTS hero_fallback_url text")) {
    throw new Error("Expected the app hero fallback migration to be additive");
  }
});

Deno.test("Postgres baseline reserves one app record target per DID", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  const table = schema.match(
    /CREATE TABLE IF NOT EXISTS app_profile_target\s*\(([\s\S]*?)\);/i,
  )?.[1] ?? "";
  if (
    !/did text PRIMARY KEY/i.test(table) || !/rkey text NOT NULL/i.test(table)
  ) {
    throw new Error("app_profile_target must make the controlling DID unique");
  }
});

Deno.test("SQLite baseline reserves one app record target per DID", async () => {
  const schema = await Deno.readTextFile(new URL("./db.ts", import.meta.url));
  const table = schema.match(
    /CREATE TABLE IF NOT EXISTS app_profile_target\s*\(([\s\S]*?)\)/i,
  )?.[1] ?? "";
  if (
    !/did TEXT PRIMARY KEY/i.test(table) || !/rkey TEXT NOT NULL/i.test(table)
  ) {
    throw new Error("SQLite app_profile_target must make each DID unique");
  }
});

Deno.test("Postgres baseline adds durable public host intent evidence", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  for (
    const column of [
      "public_intent_status text NOT NULL DEFAULT 'unknown'",
      "public_intent_source text",
      "public_intent_checked_at bigint",
      "public_intent_attempted_at bigint",
      "public_intent_evidence_json text",
    ]
  ) {
    if (!schema.includes(`ADD COLUMN IF NOT EXISTS ${column}`)) {
      throw new Error(
        `Expected the account_host ${column} migration to be additive`,
      );
    }
  }
});

Deno.test("Postgres CREATE TABLE blocks never define a column twice", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  const tables = createTableColumns(schema);
  if (tables.length === 0) {
    throw new Error("Expected to find Postgres CREATE TABLE definitions");
  }

  for (const { table, columns } of tables) {
    const seen = new Set<string>();
    for (const column of columns) {
      if (seen.has(column)) {
        throw new Error(`${table} defines column ${column} more than once`);
      }
      seen.add(column);
    }
  }

  const accountHost = tables.find(({ table }) => table === "account_host");
  if (!accountHost) throw new Error("Expected account_host CREATE TABLE block");
  const publicIntentCount =
    accountHost.columns.filter((column) => column === "public_intent_status")
      .length;
  if (publicIntentCount !== 1) {
    throw new Error(
      `account_host must define public_intent_status exactly once, got ${publicIntentCount}`,
    );
  }
});

Deno.test("Postgres baseline adds explicit operator directory visibility", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  for (
    const column of [
      "operator_listing_opt_in integer",
      "operator_listing_opted_at bigint",
    ]
  ) {
    if (!schema.includes(`ADD COLUMN IF NOT EXISTS ${column}`)) {
      throw new Error(
        `Expected the account_host ${column} migration to be additive`,
      );
    }
  }
});

Deno.test("host claim challenges add separate method binding and delivery evidence", async () => {
  const postgres = await Deno.readTextFile("sql/neon/001_initial.sql");
  const sqlite = await Deno.readTextFile(new URL("./db.ts", import.meta.url));
  if (
    !postgres.includes(
      "ADD COLUMN IF NOT EXISTS method_binding text",
    )
  ) {
    throw new Error("Expected additive Postgres method_binding migration");
  }
  if (
    !sqlite.includes(
      "ALTER TABLE account_host_claim_challenge ADD COLUMN method_binding TEXT",
    )
  ) {
    throw new Error("Expected additive SQLite method_binding migration");
  }
  if (!postgres.includes("ADD COLUMN IF NOT EXISTS delivery_id text")) {
    throw new Error("Expected additive Postgres delivery_id migration");
  }
  if (
    !sqlite.includes(
      "ALTER TABLE account_host_claim_challenge ADD COLUMN delivery_id TEXT",
    )
  ) {
    throw new Error("Expected additive SQLite delivery_id migration");
  }
});

Deno.test("host email recovery stores only an additive final DNS proof hash", async () => {
  const postgres = await Deno.readTextFile("sql/neon/001_initial.sql");
  const sqlite = await Deno.readTextFile(new URL("./db.ts", import.meta.url));
  if (
    !postgres.includes(
      "ADD COLUMN IF NOT EXISTS finalization_proof_token_hash text",
    )
  ) {
    throw new Error("Expected additive Postgres final DNS proof migration");
  }
  if (
    !sqlite.includes(
      "ALTER TABLE account_host_claim_recovery ADD COLUMN finalization_proof_token_hash TEXT",
    )
  ) {
    throw new Error("Expected additive SQLite final DNS proof migration");
  }
  if (
    !postgres.includes(
      "ALTER TABLE account_host_claim_recovery_audit\n  ADD COLUMN IF NOT EXISTS proof_token_hash text",
    ) ||
    !sqlite.includes(
      "ALTER TABLE account_host_claim_recovery_audit ADD COLUMN proof_token_hash TEXT",
    )
  ) {
    throw new Error("Expected final DNS proof hash in durable recovery audit");
  }
  for (const schema of [postgres, sqlite]) {
    if (!schema.includes("finalization_proof_token_hash")) {
      throw new Error("Expected recovery to retain the final proof hash");
    }
    if (/finalization_proof_token\s/i.test(schema)) {
      throw new Error("Recovery must never persist a plaintext DNS token");
    }
  }
});

Deno.test("host email evidence and recovery audit survive host deletion", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  for (
    const table of [
      "account_host_claim_evidence",
      "account_host_claim_recovery_audit",
    ]
  ) {
    const body = schema.match(
      new RegExp(
        `CREATE TABLE IF NOT EXISTS ${table}\\s*\\(([\\s\\S]*?)\\);`,
        "i",
      ),
    )?.[1] ?? "";
    if (!body || /REFERENCES|ON DELETE/i.test(body)) {
      throw new Error(`${table} must be durable and independent of host rows`);
    }
    if (
      NEON_TABLES_WITH_FOREIGN_KEYS.some((candidate) => candidate === table)
    ) {
      throw new Error(`${table} must not be migrated as a foreign-key table`);
    }
  }
});

Deno.test("host email recovery has bounded terminal states and append-only audit", async () => {
  const postgres = await Deno.readTextFile("sql/neon/001_initial.sql");
  const sqlite = await Deno.readTextFile(new URL("./db.ts", import.meta.url));
  for (const schema of [postgres, sqlite]) {
    for (const status of ["pending", "completed", "expired", "invalidated"]) {
      if (!schema.includes(`'${status}'`)) {
        throw new Error(`Expected recovery status ${status}`);
      }
    }
    for (const event of ["requested", "finalized", "expired", "invalidated"]) {
      if (!schema.includes(`'${event}'`)) {
        throw new Error(`Expected recovery audit event ${event}`);
      }
    }
  }
});

Deno.test("host ownership is removed with its host on Postgres and upgraded SQLite", async () => {
  const postgres = await Deno.readTextFile("sql/neon/001_initial.sql");
  const sqlite = await Deno.readTextFile(new URL("./db.ts", import.meta.url));
  const postgresClaim = postgres.match(
    /CREATE TABLE IF NOT EXISTS account_host_claim\s*\(([\s\S]*?)\);/i,
  )?.[1] ?? "";
  const sqliteClaim = sqlite.match(
    /CREATE TABLE IF NOT EXISTS account_host_claim\s*\(([\s\S]*?)\)`/i,
  )?.[1] ?? "";
  for (
    const [backend, definition] of [
      ["Postgres", postgresClaim],
      ["SQLite", sqliteClaim],
    ] as const
  ) {
    if (
      !/REFERENCES account_host\(host\) ON DELETE CASCADE/i.test(definition)
    ) {
      throw new Error(`${backend} ownership must cascade with host deletion`);
    }
  }
  if (
    !sqlite.includes(
      "DELETE FROM account_host_claim\n    WHERE NOT EXISTS",
    ) ||
    !sqlite.includes(
      "CREATE TRIGGER IF NOT EXISTS account_host_claim_host_delete",
    ) ||
    !sqlite.includes("DELETE FROM account_host_claim WHERE host = old.host")
  ) {
    throw new Error(
      "Upgraded SQLite stores must remove legacy orphans and install a deletion trigger because FKs cannot be added in place",
    );
  }
});

Deno.test("host recovery participant lookups have matching indexes on both backends", async () => {
  const postgres = await Deno.readTextFile("sql/neon/001_initial.sql");
  const sqlite = await Deno.readTextFile(new URL("./db.ts", import.meta.url));
  for (const schema of [postgres, sqlite]) {
    for (
      const index of [
        "account_host_claim_recovery_requester",
        "account_host_claim_recovery_previous_owner",
      ]
    ) {
      if (!schema.includes(index)) {
        throw new Error(`Expected recovery participant index ${index}`);
      }
    }
  }
});

Deno.test("rolling deploys cannot downgrade strong host ownership to a weaker method", async () => {
  const postgres = await Deno.readTextFile("sql/neon/001_initial.sql");
  const sqlite = await Deno.readTextFile(new URL("./db.ts", import.meta.url));
  for (const schema of [postgres, sqlite]) {
    if (!schema.includes("account_host_claim_prevent_assurance_downgrade")) {
      throw new Error("Expected a durable host-claim downgrade guard");
    }
    for (const method of ["dns_txt", "atproto_handle"]) {
      if (!schema.includes(`'${method}'`)) {
        throw new Error(`Downgrade guard must protect ${method}`);
      }
    }
    if (!schema.includes("NOT IN ('dns_txt', 'atproto_handle')")) {
      throw new Error("Downgrade guard must reject every weaker method");
    }
  }
  if (
    !postgres.includes(
      "CREATE OR REPLACE FUNCTION prevent_account_host_claim_assurance_downgrade()",
    ) ||
    !postgres.includes(
      "BEFORE UPDATE OF method ON account_host_claim",
    ) ||
    !postgres.includes("WHEN duplicate_object THEN NULL")
  ) {
    throw new Error(
      "Postgres must install the rolling-deploy downgrade guard idempotently under concurrent migration attempts",
    );
  }
  if (
    !sqlite.includes(
      "CREATE TRIGGER IF NOT EXISTS account_host_claim_prevent_assurance_downgrade",
    ) ||
    !sqlite.includes("SELECT RAISE(ABORT, 'host claim assurance downgrade')")
  ) {
    throw new Error("SQLite must install the rolling-deploy downgrade guard");
  }
});

function assertStringArrayEquals(actual: string[], expected: string[]): void {
  if (actual.length === expected.length) {
    const mismatch = actual.find((value, index) => value !== expected[index]);
    if (!mismatch) return;
  }
  throw new Error(
    `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
  );
}

function createTableColumns(
  schema: string,
): Array<{ table: string; columns: string[] }> {
  const tableConstraintKeywords = new Set([
    "check",
    "constraint",
    "exclude",
    "foreign",
    "primary",
    "unique",
  ]);
  return [
    ...schema.matchAll(
      /CREATE TABLE IF NOT EXISTS\s+([a-z_][a-z0-9_]*)\s*\(([\s\S]*?)^\);/gim,
    ),
  ].map((match) => ({
    table: match[1].toLowerCase(),
    columns: [
      ...match[2].matchAll(
        /^ {2}([a-z_][a-z0-9_]*)\s+/gim,
      ),
    ].map((column) => column[1].toLowerCase())
      .filter((column) => !tableConstraintKeywords.has(column)),
  }));
}

Deno.test("bootstrap skips retired catalog storage and preserves historical tables in place", async () => {
  const [pg, local] = await Promise.all([
    Deno.readTextFile("sql/neon/001_initial.sql"),
    Deno.readTextFile("lib/db.ts"),
  ]);
  for (
    const table of [
      "app_alias",
      "app_directory_job",
      "app_favorite",
      "app_featured",
      "app_mention",
      "app_record",
      "app_record_failure",
      "app_review",
      "featured",
      "review",
      "review_report",
      "review_response",
    ]
  ) {
    for (const schema of [pg, local]) {
      if (
        schema.includes("CREATE TABLE IF NOT EXISTS " + table + " (") ||
        new RegExp("DROP TABLE (?:IF EXISTS )?" + table + "\\b", "i").test(
          schema,
        )
      ) throw new Error("Unexpected catalog DDL for " + table);
    }
  }
});
