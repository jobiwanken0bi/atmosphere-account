import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { type DbClient, migrate, withDb } from "./db.ts";
import { saveDeveloperIdentity } from "./developer-app-access.ts";
import {
  ATMOSPHERE_LOGIN_MANIFEST_VERSION,
  deleteLoginAppForOwner,
  getLoginApp,
  getLoginAppForPicker,
  listLoginAppsForOwner,
  LoginRequestError,
  moderateLoginAppTrustReview,
  readLoginApp,
  registerLoginAppForOwner,
} from "./atmosphere-login.ts";

const clientId = "https://field.example.org/client.json";
const squatter = "did:plc:squatter";
const owner = "did:plc:realowner";

Deno.test("an app ID belongs to whoever runs its website, and a block outlasts everything", async (t) => {
  Deno.env.set("ATMOSPHERE_DB_BACKEND", "turso");
  Deno.env.set("TURSO_DATABASE_URL", "file::memory:");
  await migrate();
  for (const did of [squatter, owner]) {
    await saveDeveloperIdentity(did, {
      name: did === owner ? "Field Notes" : "Fake Notes",
      owner: did,
      homepage: "https://field.example.org/",
      logo: "",
      version: "",
    });
  }
  let namedOwner: string | null = null;
  const website = {
    fetchImpl: (() =>
      Promise.resolve(Response.json({
        version: ATMOSPHERE_LOGIN_MANIFEST_VERSION,
        client_id: clientId,
        ...(namedOwner ? { owner_did: namedOwner } : {}),
      }))) as unknown as typeof fetch,
  };
  const register = (did: string, id = clientId) =>
    registerLoginAppForOwner(did, {
      clientId: id,
      allowedReturnUris: [`https://field.example.org/${did.slice(8)}`],
    }, website);
  const moderate = (action: "block" | "unblock") =>
    moderateLoginAppTrustReview({
      clientId,
      adminDid: "did:plc:admin",
      action,
    });

  await t.step("being first isn't enough to keep it", async () => {
    await register(squatter);
    await assertRejects(() => register(owner), LoginRequestError, "owner_did");
    namedOwner = owner;
    // A takeover that can't finish leaves the old registration working.
    await assertRejects(
      () =>
        registerLoginAppForOwner(owner, {
          clientId,
          allowedReturnUris: ["https://field.example.org/realowner"],
          preferredAccountHost: "someone-elses.example",
        }, website),
      LoginRequestError,
    );
    assertEquals((await getLoginApp(clientId))?.appDid, squatter);
    await withDb((c) => c.execute("UPDATE login_app SET status = 'trusted'"));
    await register(owner);
    const app = await getLoginApp(clientId);
    assertEquals(app?.appDid, owner);
    assertEquals(app?.appName, "Field Notes");
    assertEquals(app?.status, "unverified");
    assertEquals(app?.allowedReturnUris, [
      "https://field.example.org/realowner",
    ]);
    await assertRejects(() => register(squatter), LoginRequestError);
  });

  await t.step("a blocked app can't be shed or handed on", async () => {
    await moderate("block");
    await assertRejects(
      () => deleteLoginAppForOwner(owner, clientId),
      LoginRequestError,
      "blocked",
    );
    await assertRejects(
      () => register(owner, "https://field.example.org/second.json"),
      LoginRequestError,
      "blocked",
    );
    namedOwner = squatter;
    await assertRejects(() => register(squatter), LoginRequestError);
    assertEquals((await getLoginApp(clientId))?.status, "blocked");
  });

  await t.step("until an admin lets it back in", async () => {
    await moderate("unblock");
    await register(owner, "https://field.example.org/second.json");
    assertEquals(await deleteLoginAppForOwner(owner, clientId), true);
  });

  await t.step("a blocked copycat is moved out of the way", async () => {
    namedOwner = null;
    await registerLoginAppForOwner(squatter, {
      clientId,
      allowedReturnUris: ["https://copycat.example.net/login"],
    }, website);
    await moderate("block");
    await assertRejects(() => register(owner), LoginRequestError, "owner_did");
    namedOwner = owner;
    await register(owner);
    const app = await getLoginApp(clientId);
    assertEquals([app?.appDid, app?.status], [owner, "unverified"]);
    assertEquals(app?.allowedReturnUris, [
      "https://field.example.org/realowner",
    ]);

    // Losing the address doesn't lift the block.
    const [kept] = await listLoginAppsForOwner(squatter);
    assertEquals(kept.status, "blocked");
    assertEquals(kept.clientId.startsWith(`${clientId}#blocked-`), true);
    await assertRejects(
      () => register(squatter, "https://copycat.example.net/client.json"),
      LoginRequestError,
      "blocked",
    );
    await assertRejects(
      () => deleteLoginAppForOwner(squatter, kept.clientId),
      LoginRequestError,
      "blocked",
    );
  });

  await t.step("the picker hears about every change at once", async () => {
    const seen = () => getLoginAppForPicker(clientId);
    assertEquals((await seen())?.status, "unverified");
    await moderate("block");
    assertEquals((await seen())?.status, "blocked");
    await moderate("unblock");
    const app = await seen();
    assertEquals(app?.allowedReturnUris.length, 1);
    await registerLoginAppForOwner(owner, {
      clientId,
      expectedEnvironmentRevision: app?.environmentRevision,
      allowedReturnUris: [
        "https://field.example.org/one",
        "https://field.example.org/two",
      ],
    });
    assertEquals((await seen())?.allowedReturnUris.length, 2);
    await deleteLoginAppForOwner(owner, clientId);
    assertEquals(await seen(), null);
  });
});

Deno.test("one account can have fifty apps, and showing them takes a few reads", async (t) => {
  Deno.env.set("ATMOSPHERE_DB_BACKEND", "turso");
  Deno.env.set("TURSO_DATABASE_URL", "file::memory:");
  await migrate();
  const did = "did:plc:busy";
  const identity = {
    name: "Busy Studio",
    owner: did,
    homepage: "https://busy.example.org/",
    logo: "",
    version: "",
  };
  await saveDeveloperIdentity(did, identity);
  const id = (n: number) => `https://busy.example.org/${n}.json`;
  const register = (clientId: string) =>
    registerLoginAppForOwner(did, {
      clientId,
      allowedReturnUris: ["https://busy.example.org/callback"],
    });

  await t.step("adding stops at fifty, even all at once", async () => {
    for (let n = 1; n <= 47; n++) await register(id(n));
    const results = await Promise.allSettled(
      [48, 49, 50, 51, 52, 53].map((n) => register(id(n))),
    );
    const refused = results.filter((result) => result.status === "rejected");
    assertEquals(refused.length, 3);
    for (const { reason } of refused) {
      assertEquals(reason.message.includes("the most one account"), true);
    }
    assertEquals((await listLoginAppsForOwner(did)).length, 50);
    // The ones already there can still be changed, or make room.
    await registerLoginAppForOwner(did, {
      clientId: id(1),
      allowedReturnUris: ["https://busy.example.org/new"],
      expectedEnvironmentRevision: (await getLoginApp(id(1)))
        ?.environmentRevision,
    });
    await deleteLoginAppForOwner(did, id(2));
    await register("https://busy.example.org/last.json");
  });

  /** Every statement sent to the database along the way. */
  async function statements(run: () => Promise<unknown>): Promise<string[]> {
    const sent: string[] = [];
    await withDb(async (c) => {
      const execute = c.execute;
      c.execute = ((query: { sql: string }) => {
        sent.push(query.sql.trim().split(/\s+/)[0]);
        return execute.call(c, query);
      }) as DbClient["execute"];
      try {
        await run();
      } finally {
        c.execute = execute;
      }
    });
    return sent;
  }

  await t.step("a new name reaches them all in one go", async () => {
    await withDb(async (c) => {
      await c.execute({
        sql: "UPDATE login_app SET status = 'trusted' WHERE app_did = ?",
        args: [did],
      });
      await c.execute({
        sql: "UPDATE login_app SET status = 'blocked' WHERE client_id = ?",
        args: [id(3)],
      });
    });
    assertEquals((await getLoginAppForPicker(id(1)))?.status, "trusted");
    const { rows } = await withDb((c) =>
      c.execute({
        sql: "SELECT updated_at FROM login_profile WHERE owner_did = ?",
        args: [did],
      })
    );
    await saveDeveloperIdentity(did, {
      ...identity,
      name: "Calm Studio",
      version: String(rows[0].updated_at),
    });

    // Reading one for a login never writes, and never trusts the new name.
    let app: Awaited<ReturnType<typeof readLoginApp>> = null;
    assertEquals(
      await statements(async () => app = await readLoginApp(id(1))),
      ["SELECT"],
    );
    assertEquals([app!.appName, app!.status], ["Calm Studio", "unverified"]);

    let apps: Awaited<ReturnType<typeof listLoginAppsForOwner>> = [];
    assertEquals(
      await statements(async () => apps = await listLoginAppsForOwner(did)),
      ["SELECT", "UPDATE", "SELECT"],
    );
    assertEquals(apps.length, 50);
    for (const { clientId, appName, status } of apps) {
      assertEquals(appName, "Calm Studio");
      assertEquals(status, clientId === id(3) ? "blocked" : "unverified");
    }
    assertEquals((await getLoginAppForPicker(id(1)))?.status, "unverified");
    // Saved, so reading one the usual way finds nothing left to do.
    assertEquals(
      await statements(() => getLoginApp(id(1))),
      ["SELECT", "SELECT"],
    );
    assertEquals(await getLoginApp(id(1)), await readLoginApp(id(1)));
  });
});
