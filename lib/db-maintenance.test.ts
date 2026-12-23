import { createClient } from "@libsql/client";
import { runDatabaseMaintenanceForClient } from "./db-maintenance.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`Expected ${e}, got ${a}`);
}

Deno.test("database maintenance clears expired rows and permissions nobody is using", async () => {
  const now = 1_700_000_000_500;
  const calls: Array<{ sql: string; args: unknown[] }> = [];
  const client = {
    async execute(query: string | { sql: string; args?: unknown[] }) {
      await Promise.resolve();
      const sql = typeof query === "string" ? query : query.sql;
      const args = typeof query === "string" ? [] : query.args ?? [];
      calls.push({ sql, args });
      if (/oauth_state/i.test(sql)) return { rowsAffected: 1 };
      if (/DELETE FROM oauth_session/i.test(sql)) return { rowsAffected: 2 };
      if (/app_session/i.test(sql)) return { rowsAffected: 3 };
      if (/login_selection_replay/i.test(sql)) return { rowsAffected: 4 };
      if (/login_picker_intent/i.test(sql)) return { rowsAffected: 5 };
      if (/rate_limit_bucket/i.test(sql)) return { rowsAffected: 8 };
      if (/worker_lease/i.test(sql)) return { rowsAffected: 9 };
      if (/PRAGMA optimize/i.test(sql)) return { rowsAffected: 0 };
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  const result = await runDatabaseMaintenanceForClient(client, {
    now,
    postgresBackend: true,
  });

  assertEquals(result, {
    expiredOauthStates: 1,
    expiredOauthSessions: 2,
    expiredAppSessions: 3,
    expiredLoginSelectionReplays: 4,
    expiredLoginPickerIntents: 5,
    expiredRateLimitBuckets: 8,
    expiredWorkerLeases: 9,
    optimized: false,
  });
  // Expired logins go first, so their permissions go in the same run.
  assertEquals(
    calls.map((call) => /DELETE FROM (\w+)/.exec(call.sql)?.[1]).slice(1, 3),
    ["app_session", "oauth_session"],
  );
  assertEquals(
    calls.filter((call) => /PRAGMA optimize/i.test(call.sql)).length,
    0,
  );
});

Deno.test("database maintenance optimizes SQLite-compatible backends", async () => {
  let optimized = false;
  const client = {
    async execute(query: string | { sql: string; args?: unknown[] }) {
      await Promise.resolve();
      const sql = typeof query === "string" ? query : query.sql;
      if (/PRAGMA optimize/i.test(sql)) {
        optimized = true;
        return { rowsAffected: 0 };
      }
      return { rowsAffected: 0 };
    },
  };

  const result = await runDatabaseMaintenanceForClient(client, {
    now: 1_700_000_000_500,
    postgresBackend: false,
  });

  assertEquals(optimized, true);
  assertEquals(result.optimized, true);
});

Deno.test("database maintenance works through a backlog a little at a time", async () => {
  const now = 1_700_000_000_000;
  const nowSec = now / 1000;
  const db = createClient({ url: ":memory:" });
  try {
    await db.batch([
      "CREATE TABLE oauth_state (key TEXT PRIMARY KEY, expires_at INTEGER)",
      "CREATE TABLE app_session (id TEXT PRIMARY KEY, did TEXT, expires_at INTEGER)",
      "CREATE TABLE oauth_session (did TEXT PRIMARY KEY, expires_at INTEGER)",
      "CREATE TABLE login_selection_replay (jti TEXT PRIMARY KEY, expires_at INTEGER)",
      "CREATE TABLE login_picker_intent (code_hash TEXT PRIMARY KEY, expires_at INTEGER)",
      "CREATE TABLE rate_limit_bucket (bucket_key TEXT PRIMARY KEY, reset_at INTEGER)",
      "CREATE TABLE worker_lease (name TEXT PRIMARY KEY, expires_at INTEGER)",
      `INSERT INTO oauth_state
        WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n LIMIT 2500)
        SELECT 'old-' || i, i FROM n`,
      `INSERT INTO oauth_state VALUES ('current', ${now + 1})`,
      // Used login links stay a minute past their end.
      `INSERT INTO login_selection_replay VALUES
        ('gone', ${nowSec - 61}), ('kept', ${nowSec - 59})`,
      `INSERT INTO rate_limit_bucket VALUES
        ('gone', ${now - 1}), ('kept', ${now + 1})`,
    ], "write");
    let largest = 0;
    const result = await runDatabaseMaintenanceForClient({
      async execute(query) {
        const { rowsAffected } = typeof query === "string"
          ? await db.execute(query)
          : await db.execute({ sql: query.sql, args: query.args as number[] });
        largest = Math.max(largest, rowsAffected);
        return { rowsAffected };
      },
    }, { now, postgresBackend: true });

    assertEquals(largest, 1_000);
    assertEquals(result.expiredOauthStates, 2_500);
    for (
      const [table, key, left] of [
        ["oauth_state", "key", "current"],
        ["login_selection_replay", "jti", "kept"],
        ["rate_limit_bucket", "bucket_key", "kept"],
      ]
    ) {
      const { rows } = await db.execute(`SELECT ${key} AS id FROM ${table}`);
      assertEquals(rows.map(({ id }) => id), [left]);
    }
  } finally {
    db.close();
  }
});
