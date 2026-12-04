import type { AccountHost } from "./account-hosts.ts";
import {
  accountHostContactEndpoint,
  compiledAccountHostServiceEndpoint,
} from "./account-host-endpoints.ts";
import { EdgeStaleCache } from "./edge-cache.ts";
import { isJsonMediaType, readResponseTextWithLimit } from "./security.ts";

const DIRECTORY_URL =
  "https://xrpc.pdsmoover.com/xrpc/com.pdsmoover.pds.listPds";
export const PDS_MOOVER_DIRECTORY = "https://pdsmoover.com/pds";

const REVIEW_CACHE_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 1_200;
const MAX_RESPONSE_BYTES = 256 * 1024;
const MAX_PAGES = 4;
const reviews = new EdgeStaleCache<ReadonlySet<string>>({
  freshMs: REVIEW_CACHE_MS,
  staleMs: REVIEW_CACHE_MS,
});

// These directory names represent a PDS on a different hostname. The
// association is only for attributing the review shown in the directory.
// https://github.com/blacksky-algorithms/blacksky.community#features--today
// https://notes.pckt.blog/building-our-corner-of-the-open-social-web-pcktcafe-and-more-21wfbg2/3017/3062
const REVIEWED_DIRECTORY_ALIASES = new Map([
  ["blacksky.community", "https://blacksky.app"],
  ["pckt.cafe", "https://pds.pckt.cafe"],
]);

export function hasPdsMooverVerification(
  host: Pick<AccountHost, "host" | "serviceEndpoint">,
  reviewedOrigins: ReadonlySet<string>,
): boolean {
  if (!host.serviceEndpoint) return false;
  const expected = REVIEWED_DIRECTORY_ALIASES.get(host.host) ??
    compiledAccountHostServiceEndpoint(host.host) ??
    accountHostContactEndpoint(host.host);
  if (!expected || !reviewedOrigins.has(expected)) return false;
  try {
    return new URL(host.serviceEndpoint).href === expected + "/";
  } catch {
    return false;
  }
}

export function getPdsMooverVerifiedOrigins(): Promise<ReadonlySet<string>> {
  return reviews.get(
    "verified",
    () => loadPdsMooverVerifiedOrigins().catch(() => new Set<string>()),
  );
}

export async function loadPdsMooverVerifiedOrigins(
  fetchImpl: typeof fetch = fetch,
): Promise<ReadonlySet<string>> {
  const origins = new Set<string>();
  const cursors = new Set<string>();
  const url = new URL(DIRECTORY_URL);
  url.search = new URLSearchParams({
    limit: "100",
    verifiedOnly: "true",
    activeOnly: "true",
  }).toString();
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  for (let page = 0; page < MAX_PAGES; page++) {
    const response = await fetchImpl(url.href, {
      headers: { Accept: "application/json" },
      redirect: "error",
      signal,
    });
    if (
      !response.ok || !isJsonMediaType(response.headers.get("content-type"))
    ) {
      await response.body?.cancel();
      throw new Error("PDS MOOver directory unavailable");
    }
    const body = await readResponseTextWithLimit(response, MAX_RESPONSE_BYTES);
    if (!body.ok) throw new Error("PDS MOOver directory response is too large");
    const payload = JSON.parse(body.text) as Record<string, unknown> | null;
    if (!Array.isArray(payload?.pds) || payload.pds.length > 100) {
      throw new Error("Invalid PDS MOOver directory page");
    }
    for (const row of payload.pds) {
      if (
        !row || typeof row !== "object" || row.verified !== true ||
        row.hidden !== false ||
        row.status !== "active" || typeof row.hostname !== "string"
      ) continue;
      const origin = accountHostContactEndpoint(row.hostname);
      if (origin) origins.add(origin);
    }
    const cursor = payload.cursor;
    if (cursor === undefined || cursor === "") return origins;
    if (
      typeof cursor !== "string" || cursor.length > 256 || cursors.has(cursor)
    ) {
      throw new Error("Invalid PDS MOOver directory cursor");
    }
    cursors.add(cursor);
    url.searchParams.set("cursor", cursor);
  }
  throw new Error("PDS MOOver directory has more pages than expected");
}
