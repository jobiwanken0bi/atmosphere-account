import { assert, assertEquals } from "jsr:@std/assert@1";
import type { DbClient } from "../../../lib/db.ts";
import { handler as ready } from "./ready.ts";
import { handler as serving } from "./serving.ts";

/** Stand in for the site's one database connection. */
async function withDatabase(
  execute: DbClient["execute"],
  run: () => Promise<void>,
): Promise<void> {
  const { __ATMOSPHERE_DB_RUNTIME_STATE__: state } = globalThis as unknown as {
    __ATMOSPHERE_DB_RUNTIME_STATE__: Record<string, unknown>;
  };
  const before = { ...state };
  const backend = Deno.env.get("ATMOSPHERE_DB_BACKEND");
  Deno.env.set("ATMOSPHERE_DB_BACKEND", "turso");
  Object.assign(state, {
    client: { execute },
    migrated: true,
    backend: "turso",
  });
  try {
    await run();
  } finally {
    Object.assign(state, before);
    if (backend === undefined) Deno.env.delete("ATMOSPHERE_DB_BACKEND");
    else Deno.env.set("ATMOSPHERE_DB_BACKEND", backend);
  }
}

async function ask(
  route: { GET: unknown },
): Promise<{ status: number; ok: unknown }> {
  const response = await (route.GET as () => Promise<Response>)();
  return { status: response.status, ok: (await response.json()).ok };
}

const answers = () => Promise.resolve({ rows: [], rowsAffected: 0 });
const fails = () => Promise.reject(new Error("database is down"));

Deno.test("a copy serves once it has worked, and an outage after that doesn't take it down", async () => {
  await withDatabase(fails, async () => {
    assertEquals(await ask(serving), { status: 503, ok: false });
  });
  await withDatabase(answers, async () => {
    assertEquals(await ask(serving), { status: 200, ok: true });
  });
  await withDatabase(fails, async () => {
    assertEquals(await ask(serving), { status: 200, ok: true });
    assertEquals(await ask(ready), { status: 503, ok: false });
  });
});

Deno.test("readiness answers within seconds when the database hangs", async () => {
  await withDatabase(() => new Promise(() => {}), async () => {
    const started = performance.now();
    assertEquals(await ask(ready), { status: 503, ok: false });
    assert(performance.now() - started < 5_000);
  });
});
