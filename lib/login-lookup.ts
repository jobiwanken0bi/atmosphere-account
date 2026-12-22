/**
 * What a login has to find out before it can send someone to their host: who
 * they are, and how that host takes logins. It's several trips to other
 * servers, so the login screen asks as soon as a handle is chosen, and the
 * login itself picks up the answer, or joins the wait for it.
 *
 * Kept for moments only. Everything a host says at the end of a login is still
 * checked against what was found here.
 */
import {
  type AuthServerMetadata,
  discoverAuthServer,
  type ResolvedIdentity,
  resolveIdentity,
} from "./identity.ts";

const IDENTITY_MS = 60_000;
const HOST_MS = 5 * 60_000;
const MOST_KEPT = 1_000;

/** One answer per question for a while. Failures are never kept. */
export function shortMemory<T>(
  load: (key: string) => Promise<T>,
  keepForMs: number,
  now: () => number = Date.now,
): (key: string) => Promise<T> {
  const kept = new Map<string, { answer: Promise<T>; until: number }>();
  return (key) => {
    const at = now();
    const known = kept.get(key);
    if (known && known.until > at) return known.answer;
    kept.delete(key);
    // The oldest go first, because a Map remembers the order.
    for (const [oldest, { until }] of kept) {
      if (until > at && kept.size < MOST_KEPT) break;
      kept.delete(oldest);
    }
    const answer = load(key);
    const entry = { answer, until: at + keepForMs };
    kept.set(key, entry);
    answer.catch(() => {
      if (kept.get(key) === entry) kept.delete(key);
    });
    return answer;
  };
}

const identities = shortMemory(resolveIdentity, IDENTITY_MS);
const hosts = shortMemory((pdsUrl) => discoverAuthServer(pdsUrl), HOST_MS);

export function lookUpIdentity(identifier: string): Promise<ResolvedIdentity> {
  const id = identifier.trim().replace(/^@/, "");
  return identities(id.startsWith("did:") ? id : id.toLowerCase());
}

export function lookUpHost(pdsUrl: string): Promise<AuthServerMetadata> {
  return hosts(pdsUrl);
}

/** Find out about someone's host before it's needed. Nothing waits for this. */
export function getHostReady(pdsUrl: string): void {
  hosts(pdsUrl).catch(() => {});
}
