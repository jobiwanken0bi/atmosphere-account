/**
 * Additive Login with Atmosphere ownership migration.
 *
 * `login_app` predates the one-DID-per-app model. Keep its identity columns as
 * an internal trust snapshot, but bind every owner-created client environment
 * to the stable URI of one live app profile. The backfill deliberately links a
 * legacy row only when its contact DID controls exactly one non-deleted app.
 * Ambiguous, host-only, and otherwise orphaned rows remain present but fail
 * closed as `relink_required`. They are never guessed into a profile.
 */
export const LOGIN_APP_LINK_BACKFILL_STATEMENTS = [
  `UPDATE login_app
    SET app_did = contact_did,
        app_profile_uri = (
          SELECT MIN(l.canonical_uri)
          FROM app_listing l
          WHERE l.deleted_at IS NULL
            AND (
              l.product_did = login_app.contact_did OR
              l.profile_did = login_app.contact_did OR
              l.legacy_profile_did = login_app.contact_did
            )
        ),
        link_status = 'linked'
    WHERE app_did IS NULL
      AND link_status <> 'system_fixture'
      AND contact_did IS NOT NULL
      AND (
        SELECT COUNT(*)
        FROM app_listing l
        WHERE l.deleted_at IS NULL
          AND (
            l.product_did = login_app.contact_did OR
            l.profile_did = login_app.contact_did OR
            l.legacy_profile_did = login_app.contact_did
          )
      ) = 1`,
  `UPDATE login_app
    SET link_status = 'relink_required'
    WHERE app_did IS NULL
      AND link_status <> 'relink_required'
      AND link_status <> 'system_fixture'`,
] as const;

/**
 * Give every pre-existing environment an owner-edit revision without changing
 * any identity, trust, or review state. `review_revision` is already an opaque
 * version for most active rows; the deterministic fallback only identifies a
 * legacy row and is not used as an authorization secret.
 */
export const LOGIN_APP_ENVIRONMENT_REVISION_BACKFILL_STATEMENTS = [
  `UPDATE login_app
    SET environment_revision = COALESCE(
      NULLIF(review_revision, ''),
      'legacy:' || client_id
    )
    WHERE COALESCE(environment_revision, '') = ''`,
] as const;

export const LOGIN_PROFILE_TABLE = `CREATE TABLE IF NOT EXISTS login_profile (
  owner_did text PRIMARY KEY,
  id text NOT NULL UNIQUE,
  profile_uri text NOT NULL UNIQUE,
  name text NOT NULL,
  homepage text,
  logo_uri text,
  availability text NOT NULL DEFAULT 'available'
    CHECK (availability IN ('available','moderated','taken_down','deleted')),
  updated_at bigint NOT NULL
)`;
export const IMPORT_LOGIN_PROFILES = `INSERT INTO login_profile
  (owner_did, id, profile_uri, name, homepage, logo_uri, availability, updated_at)
SELECT DISTINCT a.app_did, l.id, l.canonical_uri, l.name, l.primary_url, l.icon_url,
  CASE
    WHEN l.deleted_at IS NOT NULL THEN 'deleted'
    WHEN EXISTS (
      SELECT 1 FROM profile p
      WHERE p.profile_type = 'project' AND p.takedown_status = 'taken_down'
        AND p.did IN (l.product_did, l.profile_did, l.legacy_profile_did)
    ) THEN 'taken_down'
    WHEN COALESCE(m.status, 'visible') <> 'visible' THEN 'moderated'
    ELSE 'available'
  END, l.updated_at
FROM login_app a
JOIN app_listing l ON l.canonical_uri = a.app_profile_uri
  AND a.app_did IN (l.product_did, l.profile_did, l.legacy_profile_did)
LEFT JOIN app_moderation m ON m.listing_id = l.id
WHERE a.link_status = 'linked' AND a.contact_did = a.app_did
  AND NOT EXISTS (
    SELECT 1 FROM login_app other
    WHERE other.link_status = 'linked' AND (
      (other.app_did = a.app_did AND other.app_profile_uri <> a.app_profile_uri)
      OR (other.app_profile_uri = a.app_profile_uri AND other.app_did <> a.app_did)
    )
  )
  AND NOT EXISTS (
    SELECT 1 FROM app_listing other
    WHERE other.canonical_uri = a.app_profile_uri AND other.id <> l.id
  )
  AND NOT EXISTS (SELECT 1 FROM schema_migration WHERE id = '002_login_profile')
ON CONFLICT (owner_did) DO NOTHING`;
