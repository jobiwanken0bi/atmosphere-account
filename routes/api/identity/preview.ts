/**
 * /api/identity/preview?handle=<prefix or full handle>
 *
 * Typeahead for sign-in: uses Bluesky AppView `app.bsky.actor.searchActors` so
 * we can match from the first typed character (prefix / fuzzy), not only after
 * a complete atproto handle. Results are ranked so closer handle-prefix matches
 * float to the top as the query approaches a full handle.
 *
 * Optional: paste a full `did:…` — we resolve and return a single row.
 */

import { define } from "../../../utils.ts";
import { isDid, isHandle } from "../../../lib/identity.ts";
import { type LoginHost, loginHost } from "../../../lib/login-host.ts";
import {
  getHostReady,
  lookUpHost,
  lookUpIdentity,
} from "../../../lib/login-lookup.ts";
import { shortMemory } from "../../../lib/short-memory.ts";
import { knownAccountHostForPicker } from "../../../lib/account-hosts.ts";
import { bskyCdnAvatarUrl } from "../../../lib/avatar.ts";
import { getBskyProfile } from "../../../lib/pds.ts";
import { withRateLimit } from "../../../lib/rate-limit.ts";
import {
  isJsonMediaType,
  readResponseTextWithLimit,
} from "../../../lib/security.ts";

const BSKY_SEARCH =
  "https://public.api.bsky.app/xrpc/app.bsky.actor.searchActors";
const MAX_QUERY_LENGTH = 253;
const SEARCH_LIMIT = "8";
const SEARCH_TIMEOUT_MS = 4_000;
const MAX_SEARCH_RESPONSE_BYTES = 256 * 1024;
const SEARCH_MEMORY_MS = 60_000;
const SEARCH_REST_MS = 30_000;

export interface PreviewMatch {
  did: string;
  handle: string;
  displayName?: string;
  avatarUrl?: string;
  // Absent on fuzzy matches. Null means we resolved an unfamiliar host.
  accountHost?: ReturnType<typeof knownAccountHostForPicker>;
  /** Where this account logs in, when that's what was asked. */
  loginHost?: LoginHost | null;
}

interface PreviewSuccess {
  found: true;
  matches: PreviewMatch[];
}

interface PreviewMiss {
  found: false;
  reason: "invalid_handle" | "not_found";
}

type PreviewResponse = PreviewSuccess | PreviewMiss;

function json(
  body: PreviewResponse,
  init: ResponseInit = {},
): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=15, s-maxage=30",
      ...(init.headers ?? {}),
    },
  });
}

function parseActor(a: unknown): PreviewMatch | null {
  if (!a || typeof a !== "object") return null;
  const o = a as Record<string, unknown>;
  const did = typeof o.did === "string" ? o.did : "";
  const handle = typeof o.handle === "string" ? o.handle.toLowerCase() : "";
  if (!isDid(did) || !isHandle(handle)) return null;
  const displayName = typeof o.displayName === "string"
    ? o.displayName.slice(0, 256)
    : undefined;
  const avatarUrl = safeAvatarUrl(o.avatar);
  return { did, handle, displayName, avatarUrl };
}

function safeAvatarUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2_048) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

/** Prefer exact handle, then handle prefix, then substring / display name. */
function rankMatches(query: string, matches: PreviewMatch[]): PreviewMatch[] {
  const q = query.toLowerCase();
  const score = (m: PreviewMatch): number => {
    const h = m.handle.toLowerCase();
    const dn = (m.displayName ?? "").toLowerCase();
    if (h === q) return 0;
    if (h.startsWith(q)) return 1;
    if (dn.startsWith(q)) return 2;
    if (h.includes(q)) return 3;
    if (dn.includes(q)) return 4;
    return 5;
  };
  return [...matches].sort((a, b) => {
    const diff = score(a) - score(b);
    if (diff !== 0) return diff;
    return a.handle.localeCompare(b.handle);
  });
}

let searchAgainAt = 0;

async function searchActors(query: string): Promise<PreviewMatch[]> {
  if (Date.now() < searchAgainAt) throw new Error("searchActors is resting");
  const url = new URL(BSKY_SEARCH);
  url.searchParams.set("q", query);
  url.searchParams.set("limit", SEARCH_LIMIT);
  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    redirect: "manual",
    headers: { accept: "application/json" },
  });
  if (res.status === 429) searchAgainAt = Date.now() + SEARCH_REST_MS;
  if (!res.ok) {
    throw new Error(`searchActors HTTP ${res.status}`);
  }
  if (!isJsonMediaType(res.headers.get("content-type"))) {
    await res.body?.cancel().catch(() => {});
    throw new Error("searchActors returned a non-JSON response");
  }
  const body = await readResponseTextWithLimit(
    res,
    MAX_SEARCH_RESPONSE_BYTES,
  );
  if (!body.ok) throw new Error(`searchActors ${body.error}`);
  const json = JSON.parse(body.text) as { actors?: unknown[] };
  const out: PreviewMatch[] = [];
  const actors = Array.isArray(json.actors) ? json.actors.slice(0, 32) : [];
  for (const a of actors) {
    const m = parseActor(a);
    if (m) out.push(m);
  }
  return out;
}

/** Everyone's typing goes to Bluesky from this one address, and most people
 * start with the same few letters. */
const search = shortMemory(searchActors, SEARCH_MEMORY_MS);

export function parsePreviewActorForTest(value: unknown): PreviewMatch | null {
  return parseActor(value);
}

export async function searchPreviewActorsForTest(
  query: string,
): Promise<PreviewMatch[]> {
  return await searchActors(query);
}

// Branding is a display hint only. Never infer it from a handle suffix or
// trust an AppView profile to name the service that will handle login.
export function resolvedPreviewMatch(
  { did, handle, pdsUrl }: { did: string; handle: string; pdsUrl: string },
): PreviewMatch {
  return { did, handle, accountHost: knownAccountHostForPicker(pdsUrl) };
}

async function resolvePreview(identifier: string, hostOnly = false) {
  const identity = await lookUpIdentity(identifier);
  // Whoever looks up one exact person is about to log in as them.
  getHostReady(identity.pdsUrl);
  const match = resolvedPreviewMatch(identity);
  if (hostOnly) return match;
  // Not everyone has one, and the account is right without it.
  const profile = await getBskyProfile(identity.pdsUrl, identity.did)
    .catch(() => null);
  const cid = profile?.avatar?.ref?.$link;
  match.displayName = profile?.displayName;
  if (cid) match.avatarUrl = bskyCdnAvatarUrl(identity.did, cid);
  return match;
}

/** Finding this out is most of what starting the login takes, and the login
 * picks up the same answers. */
async function resolveLogin(identifier: string): Promise<PreviewMatch> {
  const identity = await lookUpIdentity(identifier);
  return {
    ...resolvedPreviewMatch(identity),
    loginHost: await lookUpHost(identity.pdsUrl).then(loginHost, () => null),
  };
}

export const handler = define.handlers({
  GET: withRateLimit(async (ctx) => {
    const raw = (ctx.url.searchParams.get("handle") ??
      ctx.url.searchParams.get("q") ?? "").trim()
      .replace(/^@/, "");
    if (!raw || raw.length > MAX_QUERY_LENGTH) {
      return json({ found: false, reason: "invalid_handle" });
    }

    // Resolve just one selected or exact match without running typeahead
    // again or fetching a profile from the account host.
    const resolve = ctx.url.searchParams.get("resolve");
    const hostOnly = resolve === "host";
    if (hostOnly || resolve === "login" || isDid(raw)) {
      if (!isDid(raw) && !isHandle(raw.toLowerCase())) {
        return json({ found: false, reason: "invalid_handle" });
      }
      try {
        return json({
          found: true,
          matches: [
            resolve === "login"
              ? await resolveLogin(raw)
              : await resolvePreview(raw, hostOnly),
          ],
        });
      } catch {
        return json({ found: true, matches: [] });
      }
    }

    const typed = raw.toLowerCase();
    const found = await search(typed).catch(() => null);
    // A whole handle can be looked up even when search is down.
    const resolved = isHandle(typed) && !found?.some((m) => m.handle === typed)
      ? await resolvePreview(typed).catch(() => null)
      : null;
    if (!found && !resolved) return json({ found: false, reason: "not_found" });
    const others = (found ?? []).filter((m) => m.did !== resolved?.did);
    return json({
      found: true,
      matches: rankMatches(typed, resolved ? [resolved, ...others] : others),
    });
  }, {
    scope: "identity-preview",
    capacity: 300,
    refillMs: 60_000,
  }),
});
