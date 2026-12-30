import { assertEquals } from "jsr:@std/assert@1";
import { createClient } from "@libsql/client";
import { createDbSelectionReplayStore } from "./atmosphere-login-replay.ts";
import type { DbClient } from "./db.ts";
import {
  closePostgresExecuteClient,
  createPostgresExecuteClient,
} from "./postgres.ts";

const databaseUrl = Deno.env.get("TEST_POSTGRES_DATABASE_URL");

async function acceptsEachLoginOnce(db: DbClient): Promise<void> {
  let now = 1_000;
  const store = createDbSelectionReplayStore({
    withDb: (fn) => fn(db),
    nowSec: () => now,
  });
  const expires = 1_120;
  const spend = () => store.consume!("selection-a", expires);

  assertEquals(await store.has("selection-a"), false);
  assertEquals(await spend(), true);
  assertEquals(await store.has("selection-a"), true);
  assertEquals(await spend(), false);
  assertEquals(await store.consume!("selection-b", expires), true);

  // The second it runs out is no way back in, for a used one or a new one.
  for (const late of [expires, expires + 30]) {
    now = late;
    assertEquals(await spend(), false);
    assertEquals(await store.has("selection-a"), true);
    assertEquals(await store.consume!("selection-c", expires), false);
  }
}

Deno.test("a login can be used once on SQLite", async () => {
  const db = createClient({ url: ":memory:" });
  try {
    await db.execute(`CREATE TABLE login_selection_replay (
      jti TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      consumed_at INTEGER NOT NULL
    )`);
    await acceptsEachLoginOnce(db as unknown as DbClient);
  } finally {
    db.close();
  }
});

Deno.test({
  name: "a login can be used once on Postgres",
  ignore: !databaseUrl,
  async fn() {
    const db = createPostgresExecuteClient(databaseUrl!);
    try {
      await db.withTransaction!(async (client) => {
        await client.execute(`CREATE TEMP TABLE login_selection_replay (
          jti text PRIMARY KEY,
          expires_at bigint NOT NULL,
          consumed_at bigint NOT NULL
        ) ON COMMIT DROP`);
        await acceptsEachLoginOnce(client);
      });
    } finally {
      await closePostgresExecuteClient(db);
    }
  },
});
