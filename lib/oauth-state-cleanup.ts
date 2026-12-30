const CLEANUP_INTERVAL_MS = 60_000;
const CLEANUP_BATCH_SIZE = 1_000;
/** While there's a backlog. */
const CATCH_UP_INTERVAL_MS = 1_000;
/** Each of these is a request to a host, so only a few go at a time. */
const PERMISSION_BATCH_SIZE = 25;

interface OAuthStateCleanupClient {
  execute(query: { sql: string; args: number[] }): Promise<unknown>;
}

interface Deleted {
  rows?: { did: unknown; value: unknown }[];
  rowsAffected?: number;
}

/**
 * Abandoned login attempts are never read again, so expiry checks on reads
 * cannot reclaim them. Prune one indexed batch per minute of login activity,
 * or per second until any backlog is gone. Keep each delete small so that
 * backlog cannot stall new sign-ins.
 *
 * Logins that ran out go at the same time, with any permission from a host that
 * nobody is logged in to use. `onReleased` gets those, to tell the host.
 */
export class OAuthStateCleanup {
  private nextCleanupAt = 0;

  constructor(
    private readonly onReleased: (did: string, value: string) => void =
      () => {},
  ) {}

  async run(
    client: OAuthStateCleanupClient,
    now = Date.now(),
  ): Promise<void> {
    if (now < this.nextCleanupAt) return;
    // Reserve the interval before awaiting so concurrent sign-ins cannot all
    // start cleanup. A failed attempt also backs off for the full interval.
    this.nextCleanupAt = now + CLEANUP_INTERVAL_MS;
    try {
      const states = await client.execute({
        sql: `DELETE FROM oauth_state
          WHERE expires_at < ? AND key IN (
            SELECT key FROM oauth_state
            WHERE expires_at < ? ORDER BY expires_at LIMIT ?
          )`,
        args: [now, now, CLEANUP_BATCH_SIZE],
      }) as Deleted | undefined;
      if (states?.rowsAffected === CLEANUP_BATCH_SIZE) {
        this.nextCleanupAt = now + CATCH_UP_INTERVAL_MS;
        return;
      }
      await client.execute({
        sql: `DELETE FROM app_session WHERE expires_at < ?`,
        args: [now],
      });
      const released = await client.execute({
        sql: `DELETE FROM oauth_session WHERE did IN (
            SELECT did FROM oauth_session WHERE expires_at < ? AND NOT EXISTS (
              SELECT 1 FROM app_session
              WHERE app_session.did = oauth_session.did
            ) LIMIT ?
          ) RETURNING did, value`,
        args: [now, PERMISSION_BATCH_SIZE],
      }) as Deleted | undefined;
      for (const { did, value } of released?.rows ?? []) {
        this.onReleased(String(did), String(value));
      }
    } catch (error) {
      // Maintenance must not turn a successfully stored login into a failure.
      // Database errors may contain query parameters; log only the category.
      console.warn(
        `[oauth-state] cleanup failed error=${
          error instanceof Error ? error.name : typeof error
        }`,
      );
    }
  }
}
