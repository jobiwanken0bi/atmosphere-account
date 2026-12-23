import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { b64uEncode } from "./jose.ts";
import { openFromStorage, sealForStorage } from "./secret-storage.ts";
import { withEnv } from "./test-env.ts";

const secrets = { accessToken: "access-secret", dpopPrivateJwk: { d: "key" } };
const key = (fill: number) => b64uEncode(new Uint8Array(32).fill(fill));

const withKeys = (value: string, run: () => Promise<void>) =>
  withEnv({ OAUTH_STORAGE_KEYS: value }, run);

Deno.test("a stored login is unreadable on its own and tied to its row", async () => {
  const stored = await sealForStorage("oauth_session:did:plc:a", secrets);
  assertEquals(stored.includes("access"), false);
  assertEquals(Object.keys(JSON.parse(stored)), ["enc"]);
  assertEquals(
    await openFromStorage("oauth_session:did:plc:a", stored),
    secrets,
  );
  assertEquals(await openFromStorage("oauth_session:did:plc:b", stored), null);
  assertEquals(
    stored === await sealForStorage("oauth_session:did:plc:a", secrets),
    false,
  );
});

Deno.test("logins from before encryption still open", async () => {
  assertEquals(
    await openFromStorage("oauth_session:did:plc:a", JSON.stringify(secrets)),
    secrets,
  );
});

Deno.test("storage keys can be replaced one at a time", async () => {
  let old = "";
  await withKeys(key(1), async () => {
    old = await sealForStorage("row", secrets);
  });
  await withKeys(`${key(2)}, ${key(1)}`, async () => {
    assertEquals(await openFromStorage("row", old), secrets);
  });
  await withKeys(key(2), async () => {
    assertEquals(await openFromStorage("row", old), null);
  });
  await withKeys("too-short", async () => {
    await assertRejects(
      () => sealForStorage("row", secrets),
      Error,
      "32 bytes",
    );
  });
});

Deno.test("logins stored under the session secret outlive it", async () => {
  let old = "";
  await withEnv({ SESSION_SECRET: "old", OAUTH_STORAGE_KEYS: "" }, async () => {
    old = await sealForStorage("row", secrets);
    // The first time there are separate keys.
    await withKeys(key(1), async () => {
      assertEquals(await openFromStorage("row", old), secrets);
      const next = await sealForStorage("row", secrets);
      await withEnv({ SESSION_SECRET: "another" }, async () => {
        assertEquals(await openFromStorage("row", next), secrets);
        assertEquals(await openFromStorage("row", old), null);
      });
    });
  });
  for (const keys of ["", key(1)]) {
    await withEnv({
      SESSION_SECRET: "new",
      SESSION_SECRET_PREVIOUS: "old",
      OAUTH_STORAGE_KEYS: keys,
    }, async () => {
      assertEquals(await openFromStorage("row", old), secrets);
      const next = await sealForStorage("row", secrets);
      await withEnv({ SESSION_SECRET_PREVIOUS: "" }, async () => {
        assertEquals(await openFromStorage("row", next), secrets);
        assertEquals(await openFromStorage("row", old), null);
      });
    });
  }
});
