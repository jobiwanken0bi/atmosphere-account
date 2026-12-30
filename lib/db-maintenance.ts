import { isPostgresBackend, withDb } from "./db.ts";

/** The site clears these itself and tells each host. This job can't, because it
 * has no signing key, so it leaves them a day and only takes what's left. */
const LEAVE_FOR_THE_SITE_MS = 24 * 60 * 60 * 1000;

/** Keep used login links on record a little past their end, in case one server's
 * clock runs behind. */
const KEEP_USED_LINKS_SEC = 60;

/** One big delete would slow down logins, and run out of time on a busy day. */
const BATCH_SIZE = 1_000;

/** Run after expired logins are gone. */
const CLEAR_UNUSED_PERMISSIONS_SQL =
  `DELETE FROM oauth_session WHERE expires_at < ? AND NOT EXISTS (
    SELECT 1 FROM app_session WHERE app_session.did = oauth_session.did
  )`;

export interface DatabaseMaintenanceResult {
  expiredOauthStates: number;
  expiredOauthSessions: number;
  expiredAppSessions: number;
  expiredLoginSelectionReplays: number;
  expiredLoginPickerIntents: number;
  expiredRateLimitBuckets: number;
  expiredWorkerLeases: number;
  optimized: boolean;
}

interface MaintenanceClient {
  execute: (query: string | { sql: string; args?: unknown[] }) => Promise<
    { rowsAffected?: number | bigint }
  >;
}

function rowsAffected(result: { rowsAffected?: number | bigint }): number {
  return Number(result.rowsAffected ?? 0);
}

async function deleteExpired(
  c: MaintenanceClient,
  table: string,
  key: string,
  cutoff: number,
  time = "expires_at",
): Promise<number> {
  let total = 0;
  while (true) {
    const removed = rowsAffected(
      await c.execute({
        sql: `DELETE FROM ${table} WHERE ${time} < ? AND ${key} IN (
          SELECT ${key} FROM ${table} WHERE ${time} < ? LIMIT ?
        )`,
        args: [cutoff, cutoff, BATCH_SIZE],
      }),
    );
    total += removed;
    if (removed < BATCH_SIZE) return total;
  }
}

export async function runDatabaseMaintenance(
  now = Date.now(),
): Promise<DatabaseMaintenanceResult> {
  return await withDb(async (c) => {
    return await runDatabaseMaintenanceForClient(c, {
      now,
      postgresBackend: isPostgresBackend(),
    });
  });
}

export async function runDatabaseMaintenanceForClient(
  c: MaintenanceClient,
  options: { now?: number; postgresBackend?: boolean } = {},
): Promise<DatabaseMaintenanceResult> {
  const now = options.now ?? Date.now();
  const expiredOauthStates = await deleteExpired(c, "oauth_state", "key", now);
  const expiredAppSessions = await deleteExpired(c, "app_session", "id", now);
  // A host's permission is only kept while its account is logged in somewhere.
  // `expires_at` is when the short-lived part needs refreshing. Waiting for
  // that leaves alone anyone who is logging in right now.
  const expiredOauthSessions = rowsAffected(
    await c.execute({
      sql: CLEAR_UNUSED_PERMISSIONS_SQL,
      args: [now - LEAVE_FOR_THE_SITE_MS],
    }),
  );
  const expiredLoginSelectionReplays = await deleteExpired(
    c,
    "login_selection_replay",
    "jti",
    Math.floor(now / 1000) - KEEP_USED_LINKS_SEC,
  );
  const expiredLoginPickerIntents = await deleteExpired(
    c,
    "login_picker_intent",
    "code_hash",
    now,
  );
  const expiredRateLimitBuckets = await deleteExpired(
    c,
    "rate_limit_bucket",
    "bucket_key",
    now,
    "reset_at",
  );
  const expiredWorkerLeases = await deleteExpired(
    c,
    "worker_lease",
    "name",
    now,
  );

  let optimized = false;
  if (!options.postgresBackend) {
    try {
      await c.execute("PRAGMA optimize");
      optimized = true;
    } catch {
      // Some remote SQLite-compatible providers may ignore/disable PRAGMA
      // optimize. Cleanup above is the important durable maintenance step.
    }
  }

  return {
    expiredOauthStates,
    expiredOauthSessions,
    expiredAppSessions,
    expiredLoginSelectionReplays,
    expiredLoginPickerIntents,
    expiredRateLimitBuckets,
    expiredWorkerLeases,
    optimized,
  };
}
