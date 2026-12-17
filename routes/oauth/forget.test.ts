import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { readForgetInput } from "./forget.ts";

Deno.test("forgetting goes back to where it was asked, if that's ours", async () => {
  const input = (next: string) =>
    readForgetInput(
      new Request("https://atmosphereaccount.com/oauth/forget", {
        method: "POST",
        body: new URLSearchParams({ did: "did:plc:alice", next }),
      }),
    );
  assertEquals(await input("/login/select?state=opaque&edit=1"), {
    did: "did:plc:alice",
    next: "/login/select?state=opaque&edit=1",
  });
  for (const next of ["https://evil.example/", "//evil.example/"]) {
    let refused = false;
    await input(next).then(({ next }) => refused = next === "/account")
      .catch(() => refused = true);
    assertEquals(refused, true, next);
  }
});
