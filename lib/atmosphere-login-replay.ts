import type { AtmosphereSelectionReplayStore } from "./atmosphere-login-sdk.ts";
import type { DbClient } from "./db.ts";

type WithDb = <T>(fn: (c: DbClient) => Promise<T>) => Promise<T>;

export interface DbSelectionReplayStoreOptions {
  withDb?: WithDb;
  nowSec?: () => number;
}

export function createDbSelectionReplayStore(
  options: DbSelectionReplayStoreOptions = {},
): AtmosphereSelectionReplayStore {
  const run = options.withDb ?? defaultReplayWithDb;
  const nowSec = options.nowSec ?? (() => Math.floor(Date.now() / 1000));

  // Used tokens stay on record until maintenance clears them, a while after they
  // expire, so nothing here depends on two clocks agreeing to the second.
  async function consume(jti: string, expiresAtSec: number): Promise<boolean> {
    const now = nowSec();
    if (expiresAtSec <= now) return false;
    const { rowsAffected } = await run((c) =>
      c.execute({
        sql: `
          INSERT INTO login_selection_replay (
            jti, expires_at, consumed_at
          ) VALUES (?, ?, ?)
          ON CONFLICT(jti) DO NOTHING
        `,
        args: [jti, expiresAtSec, now],
      })
    );
    return rowsAffected === 1;
  }

  return {
    async has(jti: string): Promise<boolean> {
      const { rows } = await run((c) =>
        c.execute({
          sql: `SELECT jti FROM login_selection_replay WHERE jti = ?`,
          args: [jti],
        })
      );
      return rows.length > 0;
    },
    async add(jti: string, expiresAtSec: number): Promise<void> {
      await consume(jti, expiresAtSec);
    },
    consume,
  };
}

export const dbSelectionReplayStore = createDbSelectionReplayStore();

async function defaultReplayWithDb<T>(
  fn: (c: DbClient) => Promise<T>,
): Promise<T> {
  const { withDb } = await import("./db.ts");
  return await withDb(fn);
}
