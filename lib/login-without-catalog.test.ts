import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import { dbBackend, migrate, withDb } from "./db.ts";
import { saveDeveloperIdentity } from "./developer-app-access.ts";
import {
  getLoginAppProfileForOwner,
  listLoginAppsForOwner,
  listLoginConnectionsForAccount,
  LoginRequestError,
  recordLoginSelection,
  registerLoginAppForOwner,
  resolveLoginAppForRequest,
} from "./atmosphere-login.ts";

Deno.test("a new developer can set up login and update the picker with the catalog offline", async () => {
  const previous = Deno.env.get("ATMOSPHERE_DB_BACKEND");
  const dbUrl = Deno.env.get("TURSO_DATABASE_URL");
  Deno.env.set("ATMOSPHERE_DB_BACKEND", "turso");
  Deno.env.set("TURSO_DATABASE_URL", "file::memory:");
  try {
    assertEquals(dbBackend(), "turso");
    await migrate();
    await withDb(async (c) => {
      const dbs = await c.execute("PRAGMA database_list");
      assertEquals(dbs.rows[0].file, "");
      await c.execute("ALTER TABLE app_listing RENAME TO archived_listing");
      await c.execute(
        "ALTER TABLE app_moderation RENAME TO archived_moderation",
      );
    });
    const owner = "did:plc:owner";
    const fields = {
      name: "Field Notes",
      owner,
      homepage: "https://field.example.org/",
      logo: "",
      version: "",
    };
    await saveDeveloperIdentity(owner, fields);
    const profile = await getLoginAppProfileForOwner(owner);
    assert(profile);
    const clientId = "https://field.example.org/client.json";
    const returnUri = "https://field.example.org/selection";
    const request = { clientId, returnUri, state: "private", scope: null };
    const registration = {
      clientId,
      allowedReturnUris: [returnUri, returnUri + "?mode=popup"],
    };
    await registerLoginAppForOwner(owner, registration);
    assertEquals((await listLoginAppsForOwner(owner)).length, 1);
    assertEquals((await listLoginAppsForOwner("did:plc:other")).length, 0);
    for (const uri of registration.allowedReturnUris) {
      const { app } = await resolveLoginAppForRequest({
        ...request,
        returnUri: uri,
      });
      assertEquals(app.appName, fields.name);
      assertEquals(app.appDid, owner);
      assertEquals(app.identityAvailable, true);
    }
    await assertRejects(
      () =>
        resolveLoginAppForRequest({
          ...request,
          returnUri: returnUri + "?mode=other",
        }),
      LoginRequestError,
    );
    await recordLoginSelection({
      clientId,
      did: "did:plc:user",
      handle: "user.example",
    });
    const edited = {
      ...fields,
      name: "Field Journal",
      version: String(profile.updatedAt),
    };
    await withDb((c) =>
      c.execute(
        "UPDATE login_app SET status='trusted',review_status='approved'",
      )
    );
    await saveDeveloperIdentity(owner, edited);
    await assertRejects(
      () => saveDeveloperIdentity(owner, { ...edited, name: "Overwritten" }),
      LoginRequestError,
    );
    const { app } = await resolveLoginAppForRequest(request);
    assertEquals(app.appName, edited.name);
    assertEquals(app.appProfileUri, profile.profileUri);
    assertEquals(app.allowedReturnUris, registration.allowedReturnUris);
    assert(app.status !== "trusted");
    const connections = await listLoginConnectionsForAccount("did:plc:user");
    assertEquals(connections[0].appName, edited.name);
    assertEquals(connections[0].clientId, clientId);
  } finally {
    if (previous === undefined) Deno.env.delete("ATMOSPHERE_DB_BACKEND");
    else Deno.env.set("ATMOSPHERE_DB_BACKEND", previous);
    if (dbUrl === undefined) Deno.env.delete("TURSO_DATABASE_URL");
    else Deno.env.set("TURSO_DATABASE_URL", dbUrl);
  }
});
