/** Archived media, profile access controls and the host worker cursor. */
import type { InValue } from "@libsql/client";
import { withDb } from "./db.ts";
import type {
  AccountIndicator,
  LinkEntry,
  ProfileType,
  ScreenshotEntry,
} from "./lexicons.ts";

/**
 * Approval state of the developer-facing SVG icon.
 *
 *   - `pending`  — uploaded but not yet reviewed; not served publicly.
 *   - `approved` — visible via /api/registry/icon/:did + iconUrl.
 *   - `rejected` — admin rejected; reason kept in `iconRejectedReason`.
 *
 * `null` means the profile has no icon at all.
 */
export type IconStatus = "pending" | "approved" | "rejected";

/** Historical icon access is still required to serve approved SVGs. */
export type IconAccessStatus = "requested" | "granted" | "denied";

/** A takedown hides all public media, regardless of icon approval. */
export type TakedownStatus = "taken_down";

export interface ProfileRow {
  did: string;
  handle: string;
  profileType: ProfileType;
  name: string;
  description: string;
  /** Primary web destination rendered as the Web button. May be null
   *  for legacy records created before mainLink existed. */
  mainLink: string | null;
  /** Optional App Store URL rendered as the iOS button on the public profile. */
  iosLink: string | null;
  /** Optional Android app URL rendered as the Android button on the public profile. */
  androidLink: string | null;
  /** All categories that apply (always non-empty). The first item is the
   *  primary category used for sort/grouping in lists. */
  categories: string[];
  subcategories: string[];
  /** Outbound links (atmosphere services and custom links) in author-defined order. */
  links: LinkEntry[];
  lexicons: { produces: string[]; consumes: string[] };
  accountIndicators: AccountIndicator[];
  screenshots: ScreenshotEntry[];
  avatarCid: string | null;
  avatarMime: string | null;
  /** Optional banner image rendered at the top of the project page and
   *  used as the OG/Twitter card preview when the page is shared.
   *  Recommended 1200x630 (1.91:1 OG ratio). */
  bannerCid: string | null;
  bannerMime: string | null;
  /** Optional developer-facing SVG icon. Not rendered on public profile.
   *  Approval state lives in `iconStatus`. */
  iconCid: string | null;
  iconMime: string | null;
  iconStatus: IconStatus | null;
  iconReviewedBy: string | null;
  iconReviewedAt: number | null;
  iconRejectedReason: string | null;
  /** Optional black-and-white companion to `iconCid`. Same access gate
   *  and per-icon approval lifecycle as the color icon — surfaced on
   *  the developer downloads UI alongside (or instead of) `iconCid`. */
  iconBwCid: string | null;
  iconBwMime: string | null;
  iconBwStatus: IconStatus | null;
  iconBwReviewedBy: string | null;
  iconBwReviewedAt: number | null;
  iconBwRejectedReason: string | null;
  /** Per-project SVG-upload verification state. */
  iconAccessStatus: IconAccessStatus | null;
  /** Contact email captured at request time (admin-only sees this). */
  iconAccessEmail: string | null;
  iconAccessRequestedAt: number | null;
  iconAccessReviewedAt: number | null;
  iconAccessReviewedBy: string | null;
  /** Optional reason supplied by admin when denying access. */
  iconAccessDeniedReason: string | null;
  /** Profile-level takedown state. `null` means live. */
  takedownStatus: TakedownStatus | null;
  takedownReason: string | null;
  takedownBy: string | null;
  takedownAt: number | null;
  pdsUrl: string;
  recordCid: string;
  recordRev: string;
  createdAt: number;
  indexedAt: number;
}

interface RawProfileRow {
  did: string;
  handle: string;
  profile_type: string | null;
  name: string;
  description: string;
  main_link: string | null;
  ios_link: string | null;
  android_link: string | null;
  categories: string;
  subcategories: string;
  links: string | null;
  lexicons_json: string | null;
  account_indicators_json: string | null;
  screenshots: string | null;
  avatar_cid: string | null;
  avatar_mime: string | null;
  banner_cid: string | null;
  banner_mime: string | null;
  icon_cid: string | null;
  icon_mime: string | null;
  icon_status: string | null;
  icon_reviewed_by: string | null;
  icon_reviewed_at: number | null;
  icon_rejected_reason: string | null;
  icon_bw_cid: string | null;
  icon_bw_mime: string | null;
  icon_bw_status: string | null;
  icon_bw_reviewed_by: string | null;
  icon_bw_reviewed_at: number | null;
  icon_bw_rejected_reason: string | null;
  icon_access_status: string | null;
  icon_access_email: string | null;
  icon_access_requested_at: number | null;
  icon_access_reviewed_at: number | null;
  icon_access_reviewed_by: string | null;
  icon_access_denied_reason: string | null;
  takedown_status: string | null;
  takedown_reason: string | null;
  takedown_by: string | null;
  takedown_at: number | null;
  pds_url: string;
  record_cid: string;
  record_rev: string;
  created_at: number;
  indexed_at: number;
}

function safeJsonArray(text: string | null | undefined): string[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function safeJsonLinks(text: string | null | undefined): LinkEntry[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text);
    if (!Array.isArray(v)) return [];
    return v
      .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
      .filter((x) => typeof x.kind === "string")
      .map((x) => {
        const e: LinkEntry = { kind: x.kind as string };
        if (typeof x.url === "string" && x.url) e.url = x.url;
        if (typeof x.clientId === "string" && x.clientId) {
          e.clientId = x.clientId;
        }
        if (typeof x.label === "string" && x.label) e.label = x.label;
        return e;
      });
  } catch {
    return [];
  }
}

function safeJsonScreenshots(
  text: string | null | undefined,
): ScreenshotEntry[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text);
    if (!Array.isArray(v)) return [];
    return v
      .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
      .map((x) => x.image)
      .filter((image): image is ScreenshotEntry["image"] =>
        !!image && typeof image === "object" &&
        (image as Record<string, unknown>).$type === "blob" &&
        typeof ((image as Record<string, unknown>).ref as
            | Record<
              string,
              unknown
            >
            | undefined)?.$link === "string" &&
        typeof (image as Record<string, unknown>).mimeType === "string"
      )
      .map((image) => ({ image }));
  } catch {
    return [];
  }
}

function safeJsonLexicons(text: string | null | undefined): {
  produces: string[];
  consumes: string[];
} {
  if (!text) return { produces: [], consumes: [] };
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { produces: [], consumes: [] };
    }
    const record = value as Record<string, unknown>;
    return {
      produces: Array.isArray(record.produces)
        ? record.produces.filter((x): x is string => typeof x === "string")
        : [],
      consumes: Array.isArray(record.consumes)
        ? record.consumes.filter((x): x is string => typeof x === "string")
        : [],
    };
  } catch {
    return { produces: [], consumes: [] };
  }
}

function safeJsonAccountIndicators(
  text: string | null | undefined,
): AccountIndicator[] {
  if (!text) return [];
  try {
    const value = JSON.parse(text) as unknown;
    if (!Array.isArray(value)) return [];
    return value.flatMap((raw): AccountIndicator[] => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
      const item = raw as Record<string, unknown>;
      if (typeof item.collection !== "string" || !item.collection.trim()) {
        return [];
      }
      const rkey = typeof item.rkey === "string" && item.rkey.trim()
        ? item.rkey.trim()
        : undefined;
      return [{
        collection: item.collection.trim(),
        ...(rkey ? { rkey } : {}),
      }];
    });
  } catch {
    return [];
  }
}

function normalizeIconStatus(v: string | null): IconStatus | null {
  if (v === "pending" || v === "approved" || v === "rejected") return v;
  return null;
}

function normalizeIconAccessStatus(
  v: string | null,
): IconAccessStatus | null {
  if (v === "requested" || v === "granted" || v === "denied") return v;
  return null;
}

function normalizeTakedownStatus(v: string | null): TakedownStatus | null {
  return v === "taken_down" ? "taken_down" : null;
}

function normalizeProfileType(v: string | null): ProfileType {
  return v === "user" ? "user" : "project";
}

function rowToProfile(r: RawProfileRow): ProfileRow {
  const out: ProfileRow = {
    did: r.did,
    handle: r.handle,
    profileType: normalizeProfileType(r.profile_type),
    name: r.name,
    description: r.description,
    mainLink: r.main_link && r.main_link.length > 0 ? r.main_link : null,
    iosLink: r.ios_link && r.ios_link.length > 0 ? r.ios_link : null,
    androidLink: r.android_link && r.android_link.length > 0
      ? r.android_link
      : null,
    categories: safeJsonArray(r.categories),
    subcategories: safeJsonArray(r.subcategories),
    links: safeJsonLinks(r.links),
    lexicons: safeJsonLexicons(r.lexicons_json),
    accountIndicators: safeJsonAccountIndicators(r.account_indicators_json),
    screenshots: safeJsonScreenshots(r.screenshots),
    avatarCid: r.avatar_cid,
    avatarMime: r.avatar_mime,
    bannerCid: r.banner_cid,
    bannerMime: r.banner_mime,
    iconCid: r.icon_cid,
    iconMime: r.icon_mime,
    iconStatus: normalizeIconStatus(r.icon_status),
    iconReviewedBy: r.icon_reviewed_by,
    iconReviewedAt: r.icon_reviewed_at != null
      ? Number(r.icon_reviewed_at)
      : null,
    iconRejectedReason: r.icon_rejected_reason,
    iconBwCid: r.icon_bw_cid,
    iconBwMime: r.icon_bw_mime,
    iconBwStatus: normalizeIconStatus(r.icon_bw_status),
    iconBwReviewedBy: r.icon_bw_reviewed_by,
    iconBwReviewedAt: r.icon_bw_reviewed_at != null
      ? Number(r.icon_bw_reviewed_at)
      : null,
    iconBwRejectedReason: r.icon_bw_rejected_reason,
    iconAccessStatus: normalizeIconAccessStatus(r.icon_access_status),
    iconAccessEmail: r.icon_access_email,
    iconAccessRequestedAt: r.icon_access_requested_at != null
      ? Number(r.icon_access_requested_at)
      : null,
    iconAccessReviewedAt: r.icon_access_reviewed_at != null
      ? Number(r.icon_access_reviewed_at)
      : null,
    iconAccessReviewedBy: r.icon_access_reviewed_by,
    iconAccessDeniedReason: r.icon_access_denied_reason,
    takedownStatus: normalizeTakedownStatus(r.takedown_status),
    takedownReason: r.takedown_reason,
    takedownBy: r.takedown_by,
    takedownAt: r.takedown_at != null ? Number(r.takedown_at) : null,
    pdsUrl: r.pds_url,
    recordCid: r.record_cid,
    recordRev: r.record_rev,
    createdAt: Number(r.created_at),
    indexedAt: Number(r.indexed_at),
  };
  return out;
}

/**
 * Update the pre-generated OG JPEG for a profile in-place.
 * Called after a banner upload to cache the resized image so
 * `/api/registry/og-banner/{did}` can respond instantly without
 * touching the PDS or running ImageScript on every request.
 */
export async function storeOgJpeg(
  did: string,
  jpeg: Uint8Array,
): Promise<void> {
  await withDb((c) =>
    c.execute({
      sql: `UPDATE profile SET og_jpeg = ? WHERE did = ?`,
      args: [jpeg, did],
    })
  );
}

/**
 * Read the pre-generated OG JPEG bytes for a project, or null if none
 * has been stored yet (e.g. profile pre-dates this feature).
 */
export function getOgJpeg(did: string): Promise<Uint8Array | null> {
  return withDb(async (c) => {
    const r = await c.execute({
      sql: `SELECT og_jpeg FROM profile WHERE did = ?`,
      args: [did],
    });
    if (!r.rows.length) return null;
    const raw = (r.rows[0] as unknown as { og_jpeg: unknown }).og_jpeg;
    if (!raw) return null;
    if (raw instanceof Uint8Array) return raw;
    if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
    // libSQL may return a Buffer (Node-compat) on some client builds
    if (typeof raw === "object" && "buffer" in raw) {
      return new Uint8Array((raw as { buffer: ArrayBuffer }).buffer);
    }
    return null;
  });
}

/* -------------------------------------------------------------------------- *
 * Icon-access verification (per-project)                                      *
 * -------------------------------------------------------------------------- */

export interface IconAccessRequestRow {
  did: string;
  handle: string;
  name: string;
  email: string;
  requestedAt: number;
}

export interface GrantedIconAccessRow {
  did: string;
  handle: string;
  name: string;
  email: string | null;
  reviewedAt: number;
  reviewedBy: string;
}

export interface IconAccessLookupRow {
  did: string;
  handle: string;
  name: string;
  status: string | null;
}

/**
 * Open a verification request for the SVG-icon upload feature. The
 * caller must already own a published profile (DID matches the row).
 *
 * Allowed transitions:
 *   - `null` or `denied` → `requested`
 *
 * Returns `false` if the row is currently `requested` or `granted` (no
 * change required) or the row doesn't exist.
 */
export async function requestIconAccess(
  did: string,
  email: string,
): Promise<boolean> {
  const cleanEmail = email.trim().slice(0, 320);
  return await withDb(async (c) => {
    const r = await c.execute({
      sql: `
        UPDATE profile SET
          icon_access_status = 'requested',
          icon_access_email = ?,
          icon_access_requested_at = ?,
          icon_access_reviewed_at = NULL,
          icon_access_reviewed_by = NULL,
          icon_access_denied_reason = NULL
        WHERE did = ?
          AND (icon_access_status IS NULL OR icon_access_status = 'denied')
      `,
      args: [cleanEmail, Date.now(), did],
    });
    return Number(r.rowsAffected ?? 0) > 0;
  });
}

/** Grant icon-upload access. Allowed from any state. */
export async function grantIconAccess(
  did: string,
  reviewer: string,
): Promise<boolean> {
  return await withDb(async (c) => {
    const r = await c.execute({
      sql: `
        UPDATE profile SET
          icon_access_status = 'granted',
          icon_access_reviewed_at = ?,
          icon_access_reviewed_by = ?,
          icon_access_denied_reason = NULL,
          /**
           * If an icon is already on file (uploaded back when the
           * project was previously granted, then revoked, then granted
           * again), promote it straight to approved so the developer
           * API picks up serving without a republish from the user.
           * Same logic for the black-and-white companion.
           */
          icon_status = CASE
            WHEN icon_cid IS NOT NULL THEN 'approved'
            ELSE icon_status
          END,
          icon_bw_status = CASE
            WHEN icon_bw_cid IS NOT NULL THEN 'approved'
            ELSE icon_bw_status
          END
        WHERE did = ?
      `,
      args: [Date.now(), reviewer, did],
    });
    return Number(r.rowsAffected ?? 0) > 0;
  });
}

/**
 * Resolve an admin-entered verification target. Accepts a DID or handle
 * (with or without a leading @). Taken-down rows are intentionally excluded:
 * takedown should be resolved before public verification is granted.
 */
export async function findIconAccessTarget(
  identifier: string,
): Promise<IconAccessLookupRow | null> {
  const raw = identifier.trim().replace(/^@/, "");
  if (!raw) return null;
  const where = raw.startsWith("did:")
    ? "p.did = ?"
    : "LOWER(p.handle) = LOWER(?)";
  return await withDb(async (c) => {
    const r = await c.execute({
      sql: `
        SELECT did, handle, name, icon_access_status
        FROM profile p
        WHERE ${where}
          AND p.takedown_status IS NULL
          AND p.profile_type = 'project'
        LIMIT 1
      `,
      args: [raw],
    });
    if (r.rows.length === 0) return null;
    const row = r.rows[0] as unknown as {
      did: string;
      handle: string;
      name: string;
      icon_access_status: string | null;
    };
    return {
      did: row.did,
      handle: row.handle,
      name: row.name,
      status: row.icon_access_status,
    };
  });
}

/**
 * Deny icon-upload access. Used both for the initial denial and to
 * revoke a previously-granted access (the row stays in 'denied' until
 * an admin manually re-opens via grantIconAccess).
 */
export async function denyIconAccess(
  did: string,
  reviewer: string,
  reason?: string,
): Promise<void> {
  const cleanReason = reason ? reason.trim().slice(0, 500) : null;
  await withDb(async (c) => {
    await c.execute({
      sql: `
        UPDATE profile SET
          icon_access_status = 'denied',
          icon_access_reviewed_at = ?,
          icon_access_reviewed_by = ?,
          icon_access_denied_reason = ?,
          /**
           * Stop serving any existing icon the moment access is
           * denied/revoked. The blob stays on the user's PDS untouched
           * (we don't have authority to delete it), but our serve route
           * checks icon_status alongside the access gate so flipping
           * this is enough to take it offline immediately. Mirrors for
           * the black-and-white companion.
           */
          icon_status = CASE
            WHEN icon_cid IS NOT NULL THEN 'rejected'
            ELSE icon_status
          END,
          icon_bw_status = CASE
            WHEN icon_bw_cid IS NOT NULL THEN 'rejected'
            ELSE icon_bw_status
          END
        WHERE did = ?
      `,
      args: [Date.now(), reviewer, cleanReason, did],
    });
  });
}

/** Pending verification requests, oldest first (FIFO review queue). */
export async function listPendingIconAccess(): Promise<IconAccessRequestRow[]> {
  return await withDb(async (c) => {
    const r = await c.execute(`
      SELECT did, handle, name, icon_access_email, icon_access_requested_at
      FROM profile
      WHERE icon_access_status = 'requested'
        AND profile_type = 'project'
      ORDER BY icon_access_requested_at ASC
    `);
    return r.rows.map((row) => {
      const x = row as unknown as {
        did: string;
        handle: string;
        name: string;
        icon_access_email: string | null;
        icon_access_requested_at: number | null;
      };
      return {
        did: x.did,
        handle: x.handle,
        name: x.name,
        email: x.icon_access_email ?? "",
        requestedAt: x.icon_access_requested_at != null
          ? Number(x.icon_access_requested_at)
          : 0,
      };
    });
  });
}

export async function countPendingIconAccess(): Promise<number> {
  return await withDb(async (c) => {
    const r = await c.execute(
      `SELECT COUNT(*) AS n FROM profile WHERE icon_access_status = 'requested' AND profile_type = 'project'`,
    );
    return Number((r.rows[0] as Record<string, unknown>).n ?? 0);
  });
}

/** Active profiles that are not verified and are not already in the request queue. */
export async function listUnverifiedIconAccess(): Promise<
  IconAccessLookupRow[]
> {
  return await withDb(async (c) => {
    const r = await c.execute(`
      SELECT did, handle, name, icon_access_status
      FROM profile
      WHERE takedown_status IS NULL
        AND profile_type = 'project'
        AND (icon_access_status IS NULL OR icon_access_status = 'denied')
      ORDER BY indexed_at DESC
    `);
    return r.rows.map((row) => {
      const x = row as unknown as {
        did: string;
        handle: string;
        name: string;
        icon_access_status: string | null;
      };
      return {
        did: x.did,
        handle: x.handle,
        name: x.name,
        status: x.icon_access_status,
      };
    });
  });
}

/** Currently-verified projects, most-recently-granted first. */
export async function listGrantedIconAccess(): Promise<GrantedIconAccessRow[]> {
  return await withDb(async (c) => {
    const r = await c.execute(`
      SELECT did, handle, name, icon_access_email,
             icon_access_reviewed_at, icon_access_reviewed_by
      FROM profile
      WHERE icon_access_status = 'granted'
        AND profile_type = 'project'
      ORDER BY icon_access_reviewed_at DESC
    `);
    return r.rows.map((row) => {
      const x = row as unknown as {
        did: string;
        handle: string;
        name: string;
        icon_access_email: string | null;
        icon_access_reviewed_at: number | null;
        icon_access_reviewed_by: string | null;
      };
      return {
        did: x.did,
        handle: x.handle,
        name: x.name,
        email: x.icon_access_email,
        reviewedAt: x.icon_access_reviewed_at != null
          ? Number(x.icon_access_reviewed_at)
          : 0,
        reviewedBy: x.icon_access_reviewed_by ?? "",
      };
    });
  });
}

/* -------------------------------------------------------------------------- *
 * Profile-level moderation (takedowns)                                        *
 * -------------------------------------------------------------------------- */

export interface TakenDownProfileRow {
  did: string;
  handle: string;
  name: string;
  takedownReason: string;
  takedownBy: string;
  takedownAt: number;
}

/** Hide the archived profile while preserving its media for restoration. */
export async function takedownProfile(
  did: string,
  reason: string,
  by: string,
): Promise<void> {
  await withDb(async (c) => {
    await c.execute({
      sql: `
        UPDATE profile SET
          takedown_status = 'taken_down',
          takedown_reason = ?,
          takedown_by = ?,
          takedown_at = ?
        WHERE did = ?
      `,
      args: [reason.slice(0, 500), by, Date.now(), did],
    });
  });
}

/** Reverse a takedown — clears all four columns. */
export async function restoreProfile(did: string): Promise<void> {
  await withDb(async (c) => {
    await c.execute({
      sql: `
        UPDATE profile SET
          takedown_status = NULL,
          takedown_reason = NULL,
          takedown_by = NULL,
          takedown_at = NULL
        WHERE did = ?
      `,
      args: [did],
    });
  });
}

export async function listTakenDownProfiles(): Promise<TakenDownProfileRow[]> {
  return await withDb(async (c) => {
    const r = await c.execute(`
      SELECT did, handle, name, takedown_reason, takedown_by, takedown_at
      FROM profile
      WHERE takedown_status = 'taken_down'
      ORDER BY takedown_at DESC
    `);
    return r.rows.map((row) => {
      const x = row as unknown as {
        did: string;
        handle: string;
        name: string;
        takedown_reason: string | null;
        takedown_by: string | null;
        takedown_at: number | null;
      };
      return {
        did: x.did,
        handle: x.handle,
        name: x.name,
        takedownReason: x.takedown_reason ?? "",
        takedownBy: x.takedown_by ?? "",
        takedownAt: x.takedown_at != null ? Number(x.takedown_at) : 0,
      };
    });
  });
}

export async function countTakenDownProfiles(): Promise<number> {
  return await withDb(async (c) => {
    const r = await c.execute(
      `SELECT COUNT(*) AS n FROM profile WHERE takedown_status = 'taken_down'`,
    );
    return Number((r.rows[0] as Record<string, unknown>).n ?? 0);
  });
}

const SELECT_PROFILE = `
  SELECT
    p.did,
    p.handle,
    p.profile_type,
    p.name,
    p.description,
    p.main_link,
    p.ios_link,
    p.android_link,
    p.categories,
    p.subcategories,
    p.links,
    p.lexicons_json,
    p.account_indicators_json,
    p.screenshots,
    p.avatar_cid,
    p.avatar_mime,
    p.banner_cid,
    p.banner_mime,
    p.icon_cid,
    p.icon_mime,
    p.icon_status,
    p.icon_reviewed_by,
    p.icon_reviewed_at,
    p.icon_rejected_reason,
    p.icon_bw_cid,
    p.icon_bw_mime,
    p.icon_bw_status,
    p.icon_bw_reviewed_by,
    p.icon_bw_reviewed_at,
    p.icon_bw_rejected_reason,
    p.icon_access_status,
    p.icon_access_email,
    p.icon_access_requested_at,
    p.icon_access_reviewed_at,
    p.icon_access_reviewed_by,
    p.icon_access_denied_reason,
    p.takedown_status,
    p.takedown_reason,
    p.takedown_by,
    p.takedown_at,
    p.pds_url,
    p.record_cid,
    p.record_rev,
    p.created_at,
    p.indexed_at
  FROM profile p
`;

/** Only owner and admin tooling may explicitly include hidden profiles. */
export interface ProfileLookupOptions {
  includeTakenDown?: boolean;
  profileType?: ProfileType | "any";
}

export async function getProfileByDid(
  did: string,
  opts: ProfileLookupOptions = {},
): Promise<ProfileRow | null> {
  const type = opts.profileType ?? "project";
  const where = [
    "p.did = ?",
    ...(opts.includeTakenDown ? [] : ["p.takedown_status IS NULL"]),
    ...(type === "any" ? [] : ["p.profile_type = ?"]),
  ];
  const args: InValue[] = type === "any" ? [did] : [did, type];
  return await withDb(async (c) => {
    const r = await c.execute({
      sql: `${SELECT_PROFILE} WHERE ${where.join(" AND ")} LIMIT 1`,
      args,
    });
    if (r.rows.length === 0) return null;
    return rowToProfile(r.rows[0] as unknown as RawProfileRow);
  });
}

export async function getProfileByHandle(
  handle: string,
  opts: ProfileLookupOptions = {},
): Promise<ProfileRow | null> {
  const type = opts.profileType ?? "project";
  const where = [
    "p.handle = ?",
    ...(opts.includeTakenDown ? [] : ["p.takedown_status IS NULL"]),
    ...(type === "any" ? [] : ["p.profile_type = ?"]),
  ];
  const args: InValue[] = type === "any" ? [handle] : [handle, type];
  return await withDb(async (c) => {
    const r = await c.execute({
      sql: `${SELECT_PROFILE} WHERE ${where.join(" AND ")} LIMIT 1`,
      args,
    });
    if (r.rows.length === 0) return null;
    return rowToProfile(r.rows[0] as unknown as RawProfileRow);
  });
}

/**
 * Public projection of every approved developer SVG icon. A project
 * appears once it has at least one approved variant (color or B/W);
 * the downloads UI decides which buttons to render per row based on
 * `iconCid` / `iconBwCid` presence.
 */
export async function listApprovedSvgIconProfiles(): Promise<ProfileRow[]> {
  return await withDb(async (c) => {
    const r = await c.execute({
      sql: `
        ${SELECT_PROFILE}
        WHERE p.takedown_status IS NULL
          AND p.profile_type = 'project'
          AND p.icon_access_status = 'granted'
          AND (
            (p.icon_status = 'approved'
              AND p.icon_cid IS NOT NULL
              AND p.icon_mime = 'image/svg+xml')
            OR (p.icon_bw_status = 'approved'
              AND p.icon_bw_cid IS NOT NULL
              AND p.icon_bw_mime = 'image/svg+xml')
          )
        ORDER BY LOWER(p.name) ASC, LOWER(p.handle) ASC
      `,
      args: [],
    });
    return r.rows.map((row) => rowToProfile(row as unknown as RawProfileRow));
  });
}

/* -------------------------------------------------------------------------- *
 * Jetstream cursor                                                            *
 * -------------------------------------------------------------------------- */

export async function getJetstreamCursor(): Promise<number | null> {
  return await withDb(async (c) => {
    const r = await c.execute(
      `SELECT cursor FROM jetstream_cursor WHERE id = 1`,
    );
    if (r.rows.length === 0) return null;
    return Number((r.rows[0] as Record<string, unknown>).cursor);
  });
}

export async function setJetstreamCursor(cursor: number): Promise<void> {
  const now = Date.now();
  await withDb(async (c) => {
    await c.execute({
      sql: `
        INSERT INTO jetstream_cursor (id, cursor, updated_at)
        VALUES (1, ?, ?)
        ON CONFLICT(id) DO UPDATE SET cursor=excluded.cursor, updated_at=excluded.updated_at
      `,
      args: [cursor, now],
    });
  });
}
