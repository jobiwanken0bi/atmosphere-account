/**
 * The picker's own copy of each app's registration. They hardly ever change,
 * and without it every login needs the database twice, and stops when it does.
 *
 * Only apps that may log people in are kept. One that's missing or refused is
 * looked up every time, so registering it or letting it back in works at once.
 */
import type { LoginApp } from "./atmosphere-login.ts";
import { countLogin, failureCode } from "./login-metrics.ts";
import { within } from "./short-memory.ts";

/** Also how long a block made by another server can take to arrive. */
const FRESH_MS = 30_000;
/** How long an app keeps working while the database doesn't. */
const LAST_GOOD_MS = 10 * 60_000;
/** With a copy to fall back on, nobody waits longer than this for the news. */
const WAIT_MS = 1_500;
/** Without one, long enough for a slow moment, and short enough that people
 * see our "try again" page before they give up. */
export const LONGEST_WAIT_MS = 5_000;
const MOST_KEPT = 500;

type LoadApp = (clientId: string) => Promise<LoginApp | null>;

interface Loading {
  app: Promise<LoginApp | null>;
  /** The same, but gives up when it takes too long. */
  inTime: Promise<LoginApp | null>;
}

export function createLoginAppCache(
  load: LoadApp,
  { now = Date.now, waitMs = WAIT_MS, longestWaitMs = LONGEST_WAIT_MS } = {},
) {
  const kept = new Map<string, { app: LoginApp; readAt: number }>();
  const loading = new Map<string, Loading>();

  function start(clientId: string): Loading {
    const readAt = now();
    const app = load(clientId).then((found) => {
      // Forgotten since then, so this may be from before an edit or a block.
      if (loading.get(clientId) !== entry) return found;
      kept.delete(clientId);
      if (found && mayLogPeopleIn(found)) {
        // A Map remembers the order, so the first is the one unused longest.
        if (kept.size >= MOST_KEPT) kept.delete(kept.keys().next().value!);
        kept.set(clientId, { app: found, readAt });
      }
      return found;
    }).finally(() => {
      if (loading.get(clientId) === entry) loading.delete(clientId);
    });
    const entry = { app, inTime: within(app, waitMs) };
    // Without a copy, `app` is waited for longer.
    entry.inTime.catch(() => {});
    loading.set(clientId, entry);
    return entry;
  }

  return {
    async get(clientId: string): Promise<LoginApp | null> {
      const copy = kept.get(clientId);
      const age = copy ? now() - copy.readAt : Infinity;
      if (copy && age < FRESH_MS) return copy.app;
      const { app, inTime } = loading.get(clientId) ?? start(clientId);
      if (!copy || age >= LAST_GOOD_MS) {
        return await within(app, longestWaitMs);
      }
      try {
        return await inTime;
      } catch (error) {
        countLogin("copy", failureCode(error));
        return copy.app;
      }
    },
    /** After an edit, a block or a deletion. */
    forget(clientId: string): void {
      kept.delete(clientId);
      loading.delete(clientId);
    },
    forgetAll(): void {
      kept.clear();
      loading.clear();
    },
  };
}

function mayLogPeopleIn(app: LoginApp): boolean {
  return app.identityAvailable && app.loginAvailability === "available" &&
    app.status !== "blocked";
}
