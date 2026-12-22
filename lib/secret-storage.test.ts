import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { b64uEncode } from "./jose.ts";
import { openFromStorage, sealForStorage } from "./secret-storage.ts";

const secrets = { accessToken: "access-secret", dpopPrivateJwk: { d: "key" } };
const key = (fill: number) => b64uEncode(new Uint8Array(32).fill(fill));

async function withKeys(value: string, run: () => Promise<void>) {
  const before = Deno.env.get("OAUTH_STORAGE_KEYS");
  Deno.env.set("OAUTH_STORAGE_KEYS", value);
  try {
    await run();
  } finally {
    if (before === undefined) Deno.env.delete("OAUTH_STORAGE_KEYS");
    else Deno.env.set("OAUTH_STORAGE_KEYS", before);
  }
}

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
