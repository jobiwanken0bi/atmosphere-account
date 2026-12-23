import { migratePostgresSchema } from "../scripts/migrate-postgres.ts";
import {
  closePostgresExecuteClient,
  createPostgresExecuteClient,
} from "./postgres.ts";
import {
  POSTGRES_SCHEMA_LOCK_TIMEOUT_SQL,
  POSTGRES_SCHEMA_MIGRATION_LOCK_SQL,
  withPostgresSchemaMigrationLock,
} from "./postgres-migration.ts";

const databaseUrl = Deno.env.get("TEST_POSTGRES_DATABASE_URL");

Deno.test("Postgres deploy migration locks inside the schema transaction", () => {
  const schema = [
    "-- schema",
    "BEGIN;",
    "CREATE TABLE example (id text PRIMARY KEY);",
    "COMMIT;",
  ].join("\n");

  const locked = withPostgresSchemaMigrationLock(schema);
  assertOrdered(locked, [
    "BEGIN;",
    POSTGRES_SCHEMA_MIGRATION_LOCK_SQL,
    POSTGRES_SCHEMA_LOCK_TIMEOUT_SQL,
    "CREATE TABLE example",
    "COMMIT;",
  ]);
  assertOccurrences(locked, POSTGRES_SCHEMA_MIGRATION_LOCK_SQL, 1);
});

Deno.test("Postgres deploy migration fails closed without one transaction", () => {
  for (
    const schema of [
      "CREATE TABLE example (id text);",
      "BEGIN;\nCREATE TABLE example (id text);",
      "CREATE TABLE example (id text);\nCOMMIT;",
      "BEGIN;\nBEGIN;\nCOMMIT;",
      "BEGIN;\nCOMMIT;\nCOMMIT;",
      `BEGIN;\n${POSTGRES_SCHEMA_MIGRATION_LOCK_SQL}\nCOMMIT;`,
    ]
  ) {
    assertThrows(() => withPostgresSchemaMigrationLock(schema));
  }
});

Deno.test("Railway lock wraps the real Postgres baseline without changing its source", async () => {
  const schema = await Deno.readTextFile("sql/neon/001_initial.sql");
  if (schema.includes(POSTGRES_SCHEMA_MIGRATION_LOCK_SQL)) {
    throw new Error(
      "The shared Neon/Postgres schema must not contain the Railway advisory lock",
    );
  }

  const locked = withPostgresSchemaMigrationLock(schema);
  assertOrdered(locked, [
    "BEGIN;",
    POSTGRES_SCHEMA_MIGRATION_LOCK_SQL,
    "CREATE EXTENSION IF NOT EXISTS pg_trgm",
    "COMMIT;",
  ]);
  assertOccurrences(locked, POSTGRES_SCHEMA_MIGRATION_LOCK_SQL, 1);
});

Deno.test({
  name:
    "a migration doesn't hold up logins behind someone else's long read, and runs once",
  ignore: !databaseUrl,
  async fn() {
    // Its own schema, dropped at the end, so no real table is touched.
    const space = `migration_test_${crypto.randomUUID().slice(0, 8)}`;
    const url = new URL(databaseUrl!);
    url.searchParams.set("options", `-c search_path=${space}`);
    const file = await Deno.makeTempFile({ suffix: ".sql" });
    const schema = `BEGIN;
      CREATE TABLE IF NOT EXISTS schema_migration (
        id text PRIMARY KEY, applied_at bigint NOT NULL
      );
      CREATE TABLE IF NOT EXISTS login_app (client_id text PRIMARY KEY);
      ALTER TABLE login_app ADD COLUMN IF NOT EXISTS app_name text;
      COMMIT;`.replace(/^ +/gm, "");
    const before = Deno.env.get("POSTGRES_DATABASE_URL");
    Deno.env.set("POSTGRES_DATABASE_URL", url.href);
    const db = createPostgresExecuteClient(url.href);
    try {
      await db.execute(`CREATE SCHEMA ${space}`);
      await Deno.writeTextFile(file, schema);
      const first = await migratePostgresSchema(file);
      assert(first.statements === 3, "a new database gets the whole schema");

      await db.withTransaction!(async (longRead) => {
        await longRead.execute("SELECT * FROM login_app");
        const again = await migratePostgresSchema(file);
        assert(again.statements === 0, "an unchanged schema is left alone");
      });

      await Deno.writeTextFile(file, `-- changed\n${schema}`);
      let migration: ReturnType<typeof migratePostgresSchema> | undefined;
      let waited = 0;
      try {
        await db.withTransaction!(async (longRead) => {
          await longRead.execute("SELECT * FROM login_app");
          migration = migratePostgresSchema(file);
          await new Promise((resolve) => setTimeout(resolve, 500));
          const started = performance.now();
          await db.execute("SELECT * FROM login_app");
          waited = performance.now() - started;
        });
      } finally {
        // It tries again once the long read is over.
        assert((await migration)!.statements > 0, "the change is applied");
      }
      assert(waited < 3_000, `a login waited ${Math.round(waited)}ms`);
    } finally {
      await db.execute(`DROP SCHEMA IF EXISTS ${space} CASCADE`);
      await closePostgresExecuteClient(db);
      if (before === undefined) Deno.env.delete("POSTGRES_DATABASE_URL");
      else Deno.env.set("POSTGRES_DATABASE_URL", before);
      await Deno.remove(file);
    }
  },
});

function assert(value: boolean, message: string): void {
  if (!value) throw new Error(message);
}

function assertOrdered(haystack: string, needles: string[]): void {
  let cursor = -1;
  for (const needle of needles) {
    const index = haystack.indexOf(needle, cursor + 1);
    if (index < 0) throw new Error(`Expected to find ${needle}`);
    if (index <= cursor) {
      throw new Error(`Expected ${needle} after prior value`);
    }
    cursor = index;
  }
}

function assertOccurrences(
  haystack: string,
  needle: string,
  expected: number,
): void {
  const actual = haystack.split(needle).length - 1;
  if (actual !== expected) {
    throw new Error(
      `Expected ${expected} occurrences of ${needle}, got ${actual}`,
    );
  }
}

function assertThrows(fn: () => unknown): void {
  try {
    fn();
  } catch {
    return;
  }
  throw new Error("Expected function to throw");
}
