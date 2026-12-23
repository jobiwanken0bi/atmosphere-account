/**
 * How many logins work, and why the rest don't, as one line in the log each
 * minute. Only fixed words and counts, so there's nobody in it. A registered
 * app's client ID is public, so the apps failing most are named.
 */
const LINE_EVERY_MS = 60_000;
/** Some reasons repeat a host's own error code, so there's no fixed number. */
const MOST_RESULTS = 200;
const MOST_APPS = 1_000;
const APPS_NAMED = 5;
const MOST_ID_LENGTH = 200;

/** `copy` is an app shown from memory because the database didn't answer. */
export type LoginStage =
  | "open"
  | "choose"
  | "start"
  | "callback"
  | "check"
  | "copy";

let results = new Map<string, number>();
let failingApps = new Map<string, number>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** `failingApp` is only for a client ID we've found in our own list. */
export function countLogin(
  stage: LoginStage,
  result: string,
  failingApp?: string,
): void {
  const key = `${stage}.${result}`;
  const known = results.has(key) || results.size < MOST_RESULTS;
  addOne(results, known ? key : `${stage}.other`);
  if (
    failingApp && (failingApps.has(failingApp) || failingApps.size < MOST_APPS)
  ) addOne(failingApps, failingApp);
  if (timer === undefined) {
    timer = setTimeout(flushLoginMetrics, LINE_EVERY_MS);
    Deno.unrefTimer(timer);
  }
}

/** Write what's been counted now, rather than lose it when the server stops. */
export function flushLoginMetrics(): void {
  clearTimeout(timer);
  timer = undefined;
  if (results.size === 0) return;
  const apps = [...failingApps].sort((a, b) => b[1] - a[1])
    .slice(0, APPS_NAMED)
    .map(([id, count]) => [id.slice(0, MOST_ID_LENGTH), count]);
  console.info(`[login] ${
    JSON.stringify({
      ...Object.fromEntries(results),
      ...(apps.length ? { failing_apps: Object.fromEntries(apps) } : {}),
    })
  }`);
  results = new Map();
  failingApps = new Map();
}

/** Why something broke on our side, as a code from Postgres or the system.
 * Messages can repeat what was being looked up, so they never leave here. */
export function failureCode(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const { code } = error as { code?: unknown };
  if (typeof code === "string" && /^(E[A-Z]{3,15}|[0-9A-Z]{5})$/.test(code)) {
    return code;
  }
  return /time(d )?out/i.test(error.message) ? "timeout" : "unknown";
}

function addOne(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}
