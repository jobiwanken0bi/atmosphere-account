import { assertEquals } from "jsr:@std/assert@1";
import { readCreateScreen } from "./[host].tsx";

Deno.test("a host page returns people to the account they were creating", () => {
  const create = readCreateScreen(
    "/signin?next=%2Fhosts%2Fa.example%2Fclaim&action=host_claim&name=A&capability=host&capability=media&mode=create&create_error=authorization_cancelled",
  )!;
  const back = new URL(create.href, "https://atmosphereaccount.com");
  assertEquals(back.pathname, "/signin");
  assertEquals(back.searchParams.get("mode"), "create");
  assertEquals(back.searchParams.get("next"), "/hosts/a.example/claim");
  assertEquals(back.searchParams.has("create_error"), false);
  assertEquals(create.purpose, [
    "/hosts/a.example/claim",
    undefined,
    ["host", "media"],
    "host_claim",
    "A",
  ]);
});

Deno.test("a host page only returns to a create screen of ours", () => {
  for (
    const from of [
      null,
      "/hosts?q=sky",
      "/signin?mode=signin",
      "//evil.example/signin?mode=create",
      "https://evil.example/signin?mode=create",
      "/signin?mode=create&next=https%3A%2F%2Fevil.example",
      "/signin?mode=create&action=host_manage&capability=host",
    ]
  ) assertEquals(readCreateScreen(from), null, from ?? "nothing");
});
