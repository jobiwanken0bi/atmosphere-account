import { withDb } from "./db.ts";

/**
 * Frozen references for historical publication proofs and host connections.
 * Only read exact IDs, slugs or managing DIDs. Nothing here imports, discovers
 * or updates apps. Login has its own owner-bound identity in login_profile.
 */
export interface AppListing {
  id: string;
  slug: string;
  name: string;
  description: string;
  primaryUrl: string | null;
  iconUrl: string | null;
  productDid: string | null;
  profileDid: string | null;
  legacyProfileDid: string | null;
  accountHost: string | null;
}
function nullable(value: unknown) {
  return typeof value === "string" ? value : null;
}

async function binding(
  by: "id" | "slug" | "visibleOwner" | "owner",
  value: string,
): Promise<AppListing | null> {
  const key = value.trim();
  const owner = by === "visibleOwner" || by === "owner";
  if (!key || (owner && !key.startsWith("did:"))) return null;
  const match = by === "id"
    ? "l.id = ?"
    : by === "slug"
    ? "l.slug = ?"
    : "? IN (l.product_did,l.profile_did,l.legacy_profile_did)";
  const visible = by === "visibleOwner"
    ? "AND NOT EXISTS (SELECT 1 FROM app_moderation m WHERE m.listing_id = l.id AND m.status <> 'visible')"
    : "";
  const { rows } = await withDb((c) =>
    c.execute({
      sql: `SELECT l.id,l.slug,l.name,l.description,l.primary_url,l.icon_url,
    l.product_did,l.profile_did,l.legacy_profile_did,
    (SELECT h.host FROM account_host h
      WHERE h.profile_did IN (l.product_did,l.profile_did,l.legacy_profile_did)
      ORDER BY CASE WHEN h.verification_status IN ('verified','claimed') THEN 0
                    WHEN h.source='seeded' THEN 1 ELSE 2 END,
        h.observed_account_count DESC,h.host ASC LIMIT 1) AS account_host
    FROM app_listing l WHERE l.deleted_at IS NULL AND ${match} ${visible}
    ORDER BY CASE WHEN l.atstore_listing_uri IS NOT NULL THEN 0 ELSE 1 END,
             l.updated_at DESC,l.slug ASC LIMIT 1`,
      args: [key],
    })
  );
  if (!rows.length) return null;
  const row = rows[0];
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    description: String(row.description),
    primaryUrl: nullable(row.primary_url),
    iconUrl: nullable(row.icon_url),
    productDid: nullable(row.product_did),
    profileDid: nullable(row.profile_did),
    legacyProfileDid: nullable(row.legacy_profile_did),
    accountHost: nullable(row.account_host),
  };
}
export const getAppListingById = (id: string) => binding("id", id);
export const getAppListingBySlug = (slug: string) => binding("slug", slug);
export const getVisibleAppListingByAccountDid = (did: string) =>
  binding("visibleOwner", did);
export const getManagedAppListingByAccountDid = (did: string) =>
  binding("owner", did);
