import { createClient } from "@libsql/client";
import { assert, assertEquals } from "jsr:@std/assert@1";
import { LOGIN_PROFILE_TABLE } from "./atmosphere-login-migration.ts";
import { readLoginIdentity, writeLoginIdentity } from "./login-identity.ts";
import type { DbClient } from "./db.ts";

Deno.test("login identities work without the catalog and protect owner, block and version", async () => {
  const db = createClient({ url: "file::memory:" });
  const c = db as unknown as DbClient;
  try {
    await db.execute(LOGIN_PROFILE_TABLE);
    await db.execute(
      "CREATE TABLE login_app(app_did TEXT,contact_did TEXT,link_status TEXT)",
    );
    const owner = "did:plc:owner";
    const edit = {
      name: "Test",
      homepage: "https://app.test/",
      logoUri: null,
      expectedVersion: null,
    };
    assert(await writeLoginIdentity(c, owner, edit, 10));
    assertEquals(await writeLoginIdentity(c, owner, edit, 11), false);
    assertEquals(await readLoginIdentity(c, "did:plc:other"), null);
    const first = await readLoginIdentity(c, owner);
    assert(first);
    const change = { ...edit, name: "Updated", expectedVersion: 10 };
    assertEquals(await writeLoginIdentity(c, "did:plc:other", change), false);
    assert(await writeLoginIdentity(c, owner, change, 10));
    assertEquals(await writeLoginIdentity(c, owner, change), false);
    const updated = await readLoginIdentity(c, owner);
    assertEquals(updated?.canonicalUri, first.canonicalUri);
    assertEquals(updated?.updatedAt, 11);
    await db.execute("UPDATE login_profile SET availability='moderated'");
    assertEquals(
      await writeLoginIdentity(c, owner, { ...edit, expectedVersion: 11 }),
      false,
    );
    assertEquals(
      (await readLoginIdentity(c, owner))?.availability,
      "moderated",
    );
    await db.execute(
      "INSERT INTO login_app VALUES(NULL,'did:plc:legacy','relink_required')",
    );
    assertEquals(await writeLoginIdentity(c, "did:plc:legacy", edit), false);
  } finally {
    db.close();
  }
});
