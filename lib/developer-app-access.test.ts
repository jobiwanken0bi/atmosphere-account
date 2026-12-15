import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { validateDeveloperIdentity } from "./developer-app-access.ts";
import { LoginRequestError } from "./atmosphere-login.ts";
const owner = "did:plc:owner";
const fields = {
  owner,
  name: "Example",
  homepage: "https://example.org",
  logo: "",
  version: "",
};

Deno.test("a signed-in developer can create a login identity independently of ATStore", () => {
  assertEquals(validateDeveloperIdentity(owner, fields), {
    name: "Example",
    homepage: "https://example.org/",
    logoUri: null,
    expectedVersion: null,
  });
  assertEquals(
    validateDeveloperIdentity(owner, { ...fields, version: "123" })
      .expectedVersion,
    123,
  );
});
Deno.test("identity fields reject account switches, unsafe URLs, spoofing and stale versions", () => {
  for (
    const override of [
      { owner: "did:plc:other" },
      { name: "" },
      { name: "x".repeat(81) },
      { name: "x\u202ey" },
      { version: "NaN" },
      { version: "-1" },
      { logo: "data:text/html,foo" },
      { homepage: "https://bob@example.org" },
      { homepage: "http://localhost" },
      { logo: "https://127.0.0.1" },
      { homepage: "javascript:1" },
    ]
  ) {
    assertThrows(
      () => validateDeveloperIdentity(owner, { ...fields, ...override }),
      LoginRequestError,
    );
  }
});
