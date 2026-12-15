import { createClient } from "@libsql/client";
import { assertEquals } from "jsr:@std/assert@1";
import { LOGIN_PROFILE_TABLE } from "./atmosphere-login-migration.ts";
import { readLoginHostGrants } from "./login-host-grants.ts";
import type { DbClient } from "./db.ts";
Deno.test("preferred host grants require an exact local identity and both approvals without a catalog", async () => {
  const db = createClient({ url: "file::memory:" });
  try {
    await db.execute(LOGIN_PROFILE_TABLE);
    await db.executeMultiple(`
 INSERT INTO login_profile (owner_did,id,profile_uri,name,updated_at) VALUES('did:plc:a','id','uri','Example',1);
 CREATE TABLE directory_entity_link (host TEXT,app_listing_id TEXT,app_owner_did TEXT,host_owner_did TEXT,status TEXT,relationship TEXT,host_approved_at INTEGER,app_approved_at INTEGER);
 INSERT INTO directory_entity_link VALUES
 ('good','id','did:plc:a','did:plc:host','verified','same_operator',1,1),
 ('pending','id','did:plc:a','did:plc:host','pending','same_operator',1,1),
 ('transferred','id','did:plc:a','did:plc:host','verified','same_product',NULL,1),
 ('unapproved','id','did:plc:a','did:plc:host','verified','same_product',1,NULL),
 ('host-only','id','did:plc:a','did:plc:host','verified','host_only',1,1),
 ('other','id','did:plc:b','did:plc:host','verified','same_operator',1,1);
 `);
    const identity = { listingId: "id", did: "did:plc:a", profileUri: "uri" };
    const grants = (q = identity) =>
      readLoginHostGrants(db as unknown as DbClient, q);
    assertEquals((await grants()).map((r) => r.host), ["good"]);
    assertEquals(await grants({ ...identity, did: "did:plc:b" }), []);
    assertEquals(await grants({ ...identity, profileUri: "other" }), []);
    await db.execute("UPDATE login_profile SET availability='moderated'");
    assertEquals(await grants(), []);
    await db.execute("UPDATE login_profile SET availability='available'");
    await db.execute("DELETE FROM directory_entity_link WHERE host='good'");
    assertEquals(await grants(), []);
  } finally {
    db.close();
  }
});
