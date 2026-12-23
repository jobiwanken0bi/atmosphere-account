import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import type { LoginApp } from "./atmosphere-login.ts";
import { createLoginAppCache } from "./login-app-cache.ts";
import { within } from "./short-memory.ts";

function app(clientId: string, overrides: Partial<LoginApp> = {}) {
  return {
    clientId,
    appName: "Field Notes",
    identityAvailable: true,
    loginAvailability: "available",
    status: "unverified",
    ...overrides,
  } as LoginApp;
}

/** A cache over a pretend database, with a clock that only moves when told. */
function setUp() {
  const db = {
    at: 0,
    reads: 0,
    answer: (id: string): Promise<LoginApp | null> => Promise.resolve(app(id)),
  };
  const cache = createLoginAppCache((id) => {
    db.reads++;
    return db.answer(id);
  }, { now: () => db.at, waitMs: 20 });
  const name = async () => (await cache.get("a"))?.appName;
  return { db, cache, name };
}

const down = () => Promise.reject(new Error("the database is down"));
const renamed = (id: string) => Promise.resolve(app(id, { appName: "New" }));

Deno.test("an app is read once for everyone, then again after half a minute", async () => {
  const { db, cache, name } = setUp();
  await Promise.all([cache.get("a"), cache.get("a"), cache.get("a")]);
  db.answer = renamed;
  db.at = 29_999;
  assertEquals(await name(), "Field Notes");
  assertEquals(db.reads, 1);
  db.at = 30_000;
  assertEquals(await name(), "New");
  assertEquals(db.reads, 2);
});

Deno.test("an app seen lately works for ten minutes without the database", async () => {
  const { db, cache, name } = setUp();
  await cache.get("a");
  db.answer = down;
  db.at = 599_999;
  assertEquals(await name(), "Field Notes");
  await assertRejects(() => cache.get("b"), Error, "down");
  db.at = 600_000;
  await assertRejects(() => cache.get("a"), Error, "down");
  db.answer = renamed;
  assertEquals(await name(), "New");
});

Deno.test("a slow database is only waited for once", async () => {
  const { db, cache, name } = setUp();
  await cache.get("a");
  db.at = 30_000;
  let answer = (_: LoginApp) => {};
  db.answer = () => new Promise((done) => answer = done);
  assertEquals(await name(), "Field Notes");
  assertEquals(await name(), "Field Notes");
  assertEquals(db.reads, 2);
  // Late is still useful.
  answer(app("a", { appName: "New" }));
  await new Promise((done) => setTimeout(done));
  assertEquals(await name(), "New");
  assertEquals(db.reads, 2);
});

Deno.test("a new app isn't waited for forever", async () => {
  const cache = createLoginAppCache(() => new Promise(() => {}), {
    longestWaitMs: 20,
  });
  await assertRejects(() => cache.get("a"), Error, "timed out");
});

Deno.test("an app that's missing or refused is never remembered", async () => {
  for (
    const refused of [
      null,
      app("a", { status: "blocked" }),
      app("a", { identityAvailable: false }),
      app("a", { loginAvailability: "unlinked" }),
    ]
  ) {
    const { db, cache, name } = setUp();
    await cache.get("a");
    db.answer = () => Promise.resolve(refused);
    db.at = 30_000;
    assertEquals(await cache.get("a"), refused);
    // The old copy is gone too, so an outage can't bring it back.
    db.answer = down;
    await assertRejects(() => cache.get("a"), Error, "down");
    db.answer = renamed;
    assertEquals(await name(), "New");
  }
});

Deno.test("a read from before an app was blocked can't bring it back", async () => {
  const { db, cache } = setUp();
  let answer = (_: LoginApp) => {};
  db.answer = () => new Promise((done) => answer = done);
  const early = cache.get("a");
  cache.forget("a");
  answer(app("a"));
  await early;
  const blocked = app("a", { status: "blocked" });
  db.answer = () => Promise.resolve(blocked);
  assertEquals(await cache.get("a"), blocked);
});

Deno.test("only so many apps are kept", async () => {
  const { db, cache } = setUp();
  for (let i = 0; i < 501; i++) await cache.get(`app-${i}`);
  db.reads = 0;
  await cache.get("app-1");
  assertEquals(db.reads, 0);
  await cache.get("app-0");
  assertEquals(db.reads, 1);
});

Deno.test("waiting has an end", async () => {
  assertEquals(await within(Promise.resolve("here"), 1_000), "here");
  await assertRejects(() => within(new Promise(() => {}), 5), Error, "timed");
});
