import {
  getAccountHost,
  getAccountHostClaim,
  verifiedAccountHostOwnerDid,
} from "./account-hosts.ts";
import { type DbClient, withDb } from "./db.ts";
/** The durable grant and the current claim are the only sources of host
 * authorization. An ATStore account or website cannot bestow either role.
 * Newly created identities have no legacy approvals. */
export async function listApprovedLoginHosts(
  identity: { listingId: string; did: string; profileUri: string },
) {
  if (identity.profileUri.startsWith("urn:uuid:")) return [];
  const links = await withDb((c) => readLoginHostGrants(c, identity));
  const verified = await Promise.all(links.map(async (link) => {
    const [host, claim] = await Promise.all([
      getAccountHost(link.host),
      getAccountHostClaim(link.host),
    ]);
    if (!host || !claim || claim.claimantDid !== link.hostOwnerDid) return null;
    const current = await verifiedAccountHostOwnerDid(host, claim).catch(() =>
      null
    );
    return current === link.hostOwnerDid ? link : null;
  }));
  return verified.filter((link) => link !== null);
}

export async function readLoginHostGrants(
  c: DbClient,
  identity: { listingId: string; did: string; profileUri: string },
) {
  const { rows } = await c.execute({
    sql: `SELECT d.host, d.relationship, d.host_owner_did
       FROM directory_entity_link d
       JOIN login_profile p ON p.id=d.app_listing_id AND p.owner_did=d.app_owner_did
       WHERE p.id=? AND p.owner_did=? AND p.profile_uri=? AND p.availability='available'
         AND d.status='verified' AND d.host_approved_at IS NOT NULL AND d.app_approved_at IS NOT NULL
         AND d.relationship IN ('same_product','same_operator')`,
    args: [identity.listingId, identity.did, identity.profileUri],
  });
  return rows.map((row) => ({
    host: String(row.host),
    hostOwnerDid: String(row.host_owner_did),
    relationship: String(row.relationship),
  }));
}
