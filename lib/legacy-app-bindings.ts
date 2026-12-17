import { withDb } from "./db.ts";

/**
 * Frozen references for historical publication proofs. Only reads exact slugs.
 * Nothing here imports, discovers or updates apps. Login has its own
 * owner-bound identity in login_profile.
 */
export interface AppListing {
  id: string;
  slug: string;
  productDid: string | null;
}

export async function getAppListingBySlug(
  slug: string,
): Promise<AppListing | null> {
  const key = slug.trim();
  if (!key) return null;
  const { rows } = await withDb((c) =>
    c.execute({
      sql: `SELECT id, slug, product_did FROM app_listing
        WHERE deleted_at IS NULL AND slug = ?
        ORDER BY CASE WHEN atstore_listing_uri IS NOT NULL THEN 0 ELSE 1 END,
                 updated_at DESC LIMIT 1`,
      args: [key],
    })
  );
  if (!rows.length) return null;
  const row = rows[0];
  return {
    id: String(row.id),
    slug: String(row.slug),
    productDid: typeof row.product_did === "string" ? row.product_did : null,
  };
}
