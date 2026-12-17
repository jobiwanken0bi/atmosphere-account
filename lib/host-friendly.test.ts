import { assertEquals } from "jsr:@std/assert@1";
import {
  hostDirectoryDomain,
  hostPdsDomain,
  hostSummary,
} from "./host-friendly.ts";

Deno.test("hostPdsDomain uses the public service endpoint hostname", () => {
  assertEquals(
    hostPdsDomain({
      host: "bsky.network",
      serviceEndpoint: "https://BSKY.SOCIAL/xrpc",
    }),
    "bsky.social",
  );
});

Deno.test("hostPdsDomain falls back to the inventory host", () => {
  assertEquals(
    hostPdsDomain({ host: "example.host", serviceEndpoint: null }),
    "example.host",
  );
  assertEquals(
    hostPdsDomain({ host: "example.host", serviceEndpoint: "not a URL" }),
    "example.host",
  );
});

Deno.test("public host identity stays on the registry domain", () => {
  const sparkManagedAccount = {
    host: "sprk.so",
    serviceEndpoint: "https://goldenear.us-west.host.bsky.network",
  };
  assertEquals(
    hostDirectoryDomain({ host: "SPRk.SO" }),
    "sprk.so",
  );
  assertEquals(
    hostDirectoryDomain(sparkManagedAccount),
    "sprk.so",
  );
});

Deno.test("a host's own description is shown as written", () => {
  assertEquals(
    hostSummary({ description: "  A quiet home for gardeners. " }),
    "A quiet home for gardeners.",
  );
});

Deno.test("our old stand-in sentences are never shown as a description", () => {
  for (
    const description of [
      "   ",
      "An account host observed in the public relay inventory.",
      "An account host observed from public account activity.",
      "A Spark Atmosphere domain listed while account-host details are confirmed.",
    ]
  ) {
    assertEquals(
      hostSummary({ description }),
      "This host hasn’t shared a description yet.",
    );
  }
});
