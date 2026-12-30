import type { DbClient } from "./db.ts";
export type LoginAvailability =
  | "available"
  | "moderated"
  | "taken_down"
  | "deleted";

export interface LoginIdentity {
  id: string;
  canonicalUri: string;
  slug: string;
  name: string;
  primaryUrl: string | null;
  iconUrl: string | null;
  updatedAt: number;
  availability: LoginAvailability;
}

/** A single owner-bound record. Missing, malformed or stale bindings
 * cannot authorize a different identity. */
export async function readLoginIdentity(
  c: DbClient,
  owner: string,
): Promise<LoginIdentity | null> {
  if (!owner.startsWith("did:")) return null;
  const { rows } = await c.execute({
    sql: "SELECT * FROM login_profile WHERE owner_did = ?",
    args: [owner],
  });
  return rows.length === 1 ? loginIdentityFromRow(rows[0], owner) : null;
}

export function loginIdentityFromRow(
  row: Record<string, unknown>,
  owner: string,
): LoginIdentity | null {
  if (
    row.owner_did !== owner || typeof row.profile_uri !== "string" ||
    !row.profile_uri ||
    typeof row.id !== "string" || !row.id || typeof row.name !== "string" ||
    !row.name.trim() ||
    !Number.isSafeInteger(Number(row.updated_at))
  ) return null;
  const status = row.availability;
  if (
    status !== "available" && status !== "moderated" &&
    status !== "taken_down" && status !== "deleted"
  ) return null;
  return {
    id: row.id,
    canonicalUri: row.profile_uri,
    slug: row.id,
    name: row.name,
    primaryUrl: typeof row.homepage === "string" ? row.homepage : null,
    iconUrl: typeof row.logo_uri === "string" ? row.logo_uri : null,
    updatedAt: Number(row.updated_at),
    availability: status,
  };
}

export interface LoginIdentityInput {
  name: string;
  homepage: string | null;
  logoUri: string | null;
  expectedVersion: number | null;
}

export function validLoginName(name: string): boolean {
  // Exclude control characters and bidirectional text overrides from picker labels.
  return name.trim().length > 0 && name.length <= 80 &&
    !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name);
}

/** Only the signed-in owner can update the display fields. Existing trust,
 * callback policy and stable IDs are never accepted from the form. */
export async function writeLoginIdentity(
  c: DbClient,
  owner: string,
  edit: LoginIdentityInput,
  now = Date.now(),
): Promise<boolean> {
  if (!owner.startsWith("did:") || !validLoginName(edit.name)) return false;
  const { name, homepage, logoUri, expectedVersion } = edit;
  if (expectedVersion !== null) {
    if (
      !Number.isSafeInteger(expectedVersion) || expectedVersion <= 0 ||
      expectedVersion >= Number.MAX_SAFE_INTEGER
    ) return false;
    const changed = await c.execute({
      sql:
        // The version is what trust was given to. Saving without changing
        // anything leaves it alone.
        `UPDATE login_profile SET
          updated_at = CASE
            WHEN name = ? AND COALESCE(homepage, '') = ?
              AND COALESCE(logo_uri, '') = ? THEN updated_at
            ELSE ?
          END,
          name = ?, homepage = ?, logo_uri = ?
        WHERE owner_did = ? AND updated_at = ? AND availability = 'available'`,
      args: [
        name,
        homepage ?? "",
        logoUri ?? "",
        Math.max(now, expectedVersion + 1),
        name,
        homepage,
        logoUri,
        owner,
        expectedVersion,
      ],
    });
    return Number(changed.rowsAffected) === 1;
  }
  const key = crypto.randomUUID();
  const created = await c.execute({
    sql:
      "INSERT INTO login_profile(owner_did,id,profile_uri,name,homepage,logo_uri,updated_at) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM login_app WHERE link_status <> 'system_fixture' AND (app_did=? OR (app_did IS NULL AND contact_did=?))) ON CONFLICT(owner_did) DO NOTHING",
    args: [
      owner,
      "login:" + key,
      "urn:uuid:" + key,
      name,
      homepage,
      logoUri,
      now,
      owner,
      owner,
    ],
  });
  return Number(created.rowsAffected) === 1;
}
