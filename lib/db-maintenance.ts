import { isPostgresBackend, withDb } from "./db.ts";

/** The site clears these itself and tells each host. This job can't, because it
 * has no signing key, so it leaves them a day and only takes what's left. */
const LEAVE_FOR_THE_SITE_MS = 24 * 60 * 60 * 1000;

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

function rowsAffected(result: { rowsAffected?: number | bigint }): number {
  return Number(result.rowsAffected ?? 0);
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
  c: {
    execute: (query: string | { sql: string; args?: unknown[] }) => Promise<
      { rowsAffected?: number | bigint }
    >;
  },
  options: { now?: number; postgresBackend?: boolean } = {},
): Promise<DatabaseMaintenanceResult> {
  const now = options.now ?? Date.now();
  const nowSec = Math.floor(now / 1000);
  const expiredOauthStates = rowsAffected(
    await c.execute({
      sql: `DELETE FROM oauth_state WHERE expires_at < ?`,
      args: [now],
    }),
  );
  const expiredAppSessions = rowsAffected(
    await c.execute({
      sql: `DELETE FROM app_session WHERE expires_at < ?`,
      args: [now],
    }),
  );
  // A host's permission is only kept while its account is logged in somewhere.
  // `expires_at` is when the short-lived part needs refreshing. Waiting for
  // that leaves alone anyone who is logging in right now.
  const expiredOauthSessions = rowsAffected(
    await c.execute({
      sql: CLEAR_UNUSED_PERMISSIONS_SQL,
      args: [now - LEAVE_FOR_THE_SITE_MS],
    }),
  );
  const expiredLoginSelectionReplays = rowsAffected(
    await c.execute({
      sql: `DELETE FROM login_selection_replay WHERE expires_at <= ?`,
      args: [nowSec],
    }),
  );
  const expiredLoginPickerIntents = rowsAffected(
    await c.execute({
      sql: `DELETE FROM login_picker_intent WHERE expires_at <= ?`,
      args: [now],
    }),
  );
  const expiredRateLimitBuckets = rowsAffected(
    await c.execute({
      sql: `DELETE FROM rate_limit_bucket WHERE reset_at < ?`,
      args: [now],
    }),
  );
  const expiredWorkerLeases = rowsAffected(
    await c.execute({
      sql: `DELETE FROM worker_lease WHERE expires_at < ?`,
      args: [now],
    }),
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
