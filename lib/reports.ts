import { withDb } from "./db.ts";

/** Close outstanding historical reports on a media takedown. New catalog
 * reports and moderation queues are no longer accepted by this service. */
export async function resolveOpenReportsForTarget(
  targetDid: string,
  resolver: string,
  notes?: string | null,
): Promise<number> {
  return await withDb(async (c) => {
    const r = await c.execute({
      sql: `
        UPDATE report SET
          status = 'actioned',
          admin_notes = ?,
          resolved_at = ?,
          resolved_by = ?
        WHERE target_did = ? AND status = 'open'
      `,
      args: [notes ?? null, Date.now(), resolver, targetDid],
    });
    return Number(r.rowsAffected ?? 0);
  });
}
