import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { migrate, withDb } from "./db.ts";
import { saveDeveloperIdentity } from "./developer-app-access.ts";
import {
  ATMOSPHERE_LOGIN_MANIFEST_VERSION,
  deleteLoginAppForOwner,
  getLoginApp,
  LoginRequestError,
  moderateLoginAppTrustReview,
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
});
