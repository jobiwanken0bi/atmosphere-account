import { define } from "../utils.ts";
import { flushLoginMetrics } from "./login-metrics.ts";

/** Railway stops the old copy for good 30 seconds after asking it to go. */
const LONGEST_WAIT_MS = 20_000;

let inFlight = 0;

/** First in line, so it sees every request. */
export const countRequestsMiddleware = define.middleware(async (ctx) => {
  inFlight++;
  try {
    return await ctx.next();
  } finally {
    // Settles once the visitor has the whole answer, or has gone away.
    Promise.resolve(ctx.info.completed).catch(() => {}).finally(() => {
      inFlight--;
    });
  }
});

/** Someone may be halfway back from their host with a code that works once, so
 * let every request finish before a new release replaces this copy. */
export function finishRequestsBeforeStopping(): void {
  Deno.addSignalListener("SIGTERM", async () => {
    const giveUpAt = Date.now() + LONGEST_WAIT_MS;
    while (inFlight > 0 && Date.now() < giveUpAt) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    flushLoginMetrics();
    Deno.exit(0);
  });
}
