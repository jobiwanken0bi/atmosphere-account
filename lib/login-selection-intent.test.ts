import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import {
  createLoginSelectionIntent,
  readLoginSelectionIntent,
} from "./login-selection-intent.ts";
import { seal } from "./secret-storage.ts";

const request = {
  clientId: "https://app.example/client.json",
  returnUri: "https://app.example/callback",
  state: "state-value",
  scope: "atproto",
};
const now = 1_800_000_000_000;

Deno.test("an account link is safe in an address and opens more than once", async () => {
  const code = await createLoginSelectionIntent(request, "did:plc:one", now);
  assertEquals(/^[A-Za-z0-9_.-]+$/.test(code), true);
  for (const later of [now, now + 29 * 60_000]) {
    assertEquals(await readLoginSelectionIntent(code, later), {
      request,
      did: "did:plc:one",
      expired: false,
    });
  }
});

Deno.test("an expired account link still names its request", async () => {
  const code = await createLoginSelectionIntent(request, "did:plc:one", now);
  assertEquals(await readLoginSelectionIntent(code, now + 31 * 60_000), {
    request,
    did: "did:plc:one",
    expired: true,
  });
});

Deno.test("a changed, borrowed or oversized account link is refused", async () => {
  const code = await createLoginSelectionIntent(request, "did:plc:one", now);
  const middle = code.length - 20;
  const changed = code.slice(0, middle) +
    (code[middle] === "A" ? "B" : "A") + code.slice(middle + 1);
  const borrowed = await seal("oauth_state:x", {
    request,
    did: "did:plc:one",
    expiresAt: now + 1,
  });
  for (const bad of [changed, borrowed, "", "abc", "x".repeat(13_000)]) {
    assertEquals(await readLoginSelectionIntent(bad, now), null);
  }
});

Deno.test("an account link needs a whole request", async () => {
  await assertRejects(() =>
    createLoginSelectionIntent({ ...request, state: "" }, "did:plc:one")
  );
  await assertRejects(() => createLoginSelectionIntent(request, "alice"));
});
