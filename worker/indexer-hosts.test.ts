import { assertEquals } from "jsr:@std/assert@1";
import { HOST_PROFILE_NSID, HOST_SERVICE_NSID } from "../lib/lexicons.ts";
import { buildJetstreamUrl } from "./indexer.ts";

Deno.test("Jetstream subscribes exclusively to host records and resumes its cursor", () => {
  const params = new URL(buildJetstreamUrl(8765)).searchParams;
  assertEquals(params.getAll("wantedCollections"), [
    HOST_PROFILE_NSID,
    HOST_SERVICE_NSID,
  ]);
  assertEquals(params.get("cursor"), "8765");
});
