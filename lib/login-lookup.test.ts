import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { shortMemory } from "./short-memory.ts";

Deno.test("a login shares a lookup that's already under way", async () => {
  let asked = 0;
  let answer = (_: string) => {};
  const look = shortMemory(
    () => (asked++, new Promise<string>((done) => answer = done)),
    1_000,
  );
  const early = look("alice.example");
  const login = look("alice.example");
  answer("did:plc:alice");
  assertEquals([await early, await login], ["did:plc:alice", "did:plc:alice"]);
  assertEquals(asked, 1);
});

Deno.test("lookups are asked again once they're old", async () => {
  let at = 0;
  let asked = 0;
  const look = shortMemory(() => Promise.resolve(++asked), 1_000, () => at);
  assertEquals(await look("a"), 1);
  at = 999;
  assertEquals(await look("a"), 1);
  at = 1_000;
  assertEquals(await look("a"), 2);
  assertEquals(await look("b"), 3);
});

Deno.test("a lookup that failed is tried again straight away", async () => {
  let asked = 0;
  const look = shortMemory(
    () =>
      ++asked === 1
        ? Promise.reject(new Error("the host was asleep"))
        : Promise.resolve("awake"),
    60_000,
  );
  await assertRejects(() => look("a"), Error, "asleep");
  assertEquals(await look("a"), "awake");
});

Deno.test("lookups never pile up", async () => {
  let asked = 0;
  const look = shortMemory((key) => (asked++, Promise.resolve(key)), 60_000);
  for (let i = 0; i < 1_500; i++) await look(`person-${i}`);
  asked = 0;
  await look("person-1499");
  assertEquals(asked, 0);
  await look("person-0");
  assertEquals(asked, 1);
});
