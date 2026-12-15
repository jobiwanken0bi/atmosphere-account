import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { HOST_PROFILE_NSID, HOST_SERVICE_NSID } from "../lib/lexicons.ts";
import {
  buildJetstreamUrl,
  HostReplayCursor,
  indexerFailureLogFields,
} from "./indexer.ts";

Deno.test("Jetstream subscribes exclusively to host records and resumes its cursor", () => {
  const params = new URL(buildJetstreamUrl(8765)).searchParams;
  assertEquals(params.getAll("wantedCollections"), [
    HOST_PROFILE_NSID,
    HOST_SERVICE_NSID,
  ]);
  assertEquals(params.get("cursor"), "8765");
});

function replay(
  time_us: number,
  kind: string,
  collection: string = HOST_PROFILE_NSID,
) {
  return {
    did: "did:plc:example",
    kind,
    time_us,
    commit: kind === "commit"
      ? { rev: "1", rkey: "self", operation: "update" as const, collection }
      : undefined,
  };
}

Deno.test("replayed account traffic cannot fill the host queue or skip an unfinished write", () => {
  const progress = new HostReplayCursor(10, 2);
  const first = replay(12, "commit");
  const second = replay(14, "commit", HOST_SERVICE_NSID);
  assertEquals(progress.accept(replay(11, "identity")), false);
  assertEquals(progress.accept(first), true);
  assertEquals(
    progress.accept(replay(13, "commit", "other.app.record")),
    false,
  );
  assertEquals(progress.accept(second), true);
  for (let i = 15; i <= 10_000; i++) {
    assertEquals(
      progress.accept(replay(i, i % 2 ? "identity" : "account")),
      false,
    );
  }
  assertEquals(progress.checkpoint, 11);
  progress.complete(first);
  assertEquals(progress.checkpoint, 12);
  progress.complete(second);
  assertEquals(progress.checkpoint, 10_000);
  assertEquals(progress.accept(replay(9_999, "identity")), false);
  assertEquals(progress.checkpoint, 10_000);
});

Deno.test("a full host queue or failed host write leaves a safe restart point", () => {
  const progress = new HostReplayCursor(null, 1);
  assertEquals(progress.accept(replay(1, "account")), false);
  assertEquals(progress.accept(replay(2, "commit")), true);
  assertEquals(progress.accept(replay(3, "identity")), false);
  const error = assertThrows(() => progress.accept(replay(4, "commit")));
  assertEquals(indexerFailureLogFields(error), {
    kind: "host_backlog",
    httpStatus: null,
  });
  assertEquals(progress.checkpoint, 1);
  const retry = new HostReplayCursor(progress.checkpoint, 1);
  const event = replay(2, "commit");
  assertEquals(retry.accept(event), true);
  retry.complete(event);
  assertEquals(retry.checkpoint, 2);
});
