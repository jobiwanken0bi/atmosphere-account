import { assertEquals } from "jsr:@std/assert@1";
import { dbBackend, migrate, withDb } from "./db.ts";
import {
  getProfileByDid,
  getProfileByHandle,
  listApprovedSvgIconProfiles,
  restoreProfile,
  takedownProfile,
} from "./registry.ts";

Deno.test("archived media still enforces icon approval and takedowns with no catalog writer", async () => {
  const previous = Deno.env.get("ATMOSPHERE_DB_BACKEND");
  const url = Deno.env.get("TURSO_DATABASE_URL");
  Deno.env.set("ATMOSPHERE_DB_BACKEND", "turso");
  Deno.env.set("TURSO_DATABASE_URL", "file::memory:");
  try {
    assertEquals(dbBackend(), "turso");
    await migrate();
    const did = "did:plc:archivedmedia";
    const handle = "archived.example.org";
    await withDb(async (c) => {
      assertEquals((await c.execute("PRAGMA database_list")).rows[0].file, "");
      await c.execute({
        sql: `INSERT INTO profile (
        did,handle,name,description,pds_url,record_cid,record_rev,created_at,indexed_at,
        icon_cid,icon_mime,icon_status,icon_access_status,avatar_cid) VALUES
        (?,?,'Archived','Example','https://pds.example.org','cid','rev',1,1,
        'svg','image/svg+xml','pending','granted','avatar')`,
        args: [did, handle],
      });
    });
    assertEquals((await getProfileByDid(did))?.avatarCid, "avatar");
    assertEquals((await getProfileByHandle(handle))?.did, did);
    assertEquals(await listApprovedSvgIconProfiles(), []);
    await withDb((c) =>
      c.execute({
        sql: "UPDATE profile SET icon_status='approved' WHERE did=?",
        args: [did],
      })
    );
    assertEquals((await listApprovedSvgIconProfiles()).map((r) => r.did), [
      did,
    ]);
    await takedownProfile(did, "fixture", "did:plc:admin");
    assertEquals(await getProfileByDid(did), null);
    assertEquals(await getProfileByHandle(handle), null);
    assertEquals(await listApprovedSvgIconProfiles(), []);
    assertEquals(
      (await getProfileByDid(did, { includeTakenDown: true }))?.takedownReason,
      "fixture",
    );
    await restoreProfile(did);
    assertEquals((await getProfileByDid(did))?.avatarCid, "avatar");
    assertEquals((await listApprovedSvgIconProfiles()).map((r) => r.did), [
      did,
    ]);
  } finally {
    if (previous === undefined) Deno.env.delete("ATMOSPHERE_DB_BACKEND");
    else Deno.env.set("ATMOSPHERE_DB_BACKEND", previous);
    if (url === undefined) Deno.env.delete("TURSO_DATABASE_URL");
    else Deno.env.set("TURSO_DATABASE_URL", url);
  }
});
