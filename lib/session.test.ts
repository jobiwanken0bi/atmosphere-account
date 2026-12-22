import { createClient } from "@libsql/client";
import { runDatabaseMaintenanceForClient } from "./db-maintenance.ts";
import type { DbClient } from "./db.ts";
import {
  endSession,
  shouldBypassSessionForPublicMedia,
  shouldHydrateAccountDetails,
} from "./session.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}, got ${String(actual)}`);
  }
}

Deno.test("session details fully hydrate when no appview is configured", () => {
  assertEquals(shouldHydrateAccountDetails("/", false), true);
  assertEquals(shouldHydrateAccountDetails("/docs", false), true);
  assertEquals(shouldHydrateAccountDetails("/signin", false), true);
  assertEquals(shouldHydrateAccountDetails("/apps/manage", false), true);
});

Deno.test("session details stay lightweight for Deno shell pages when appview is configured", () => {
  assertEquals(shouldHydrateAccountDetails("/", true), false);
  assertEquals(shouldHydrateAccountDetails("/docs", true), false);
  assertEquals(shouldHydrateAccountDetails("/signin", true), false);
  assertEquals(
    shouldHydrateAccountDetails("/examples/atmosphere-login/app", true),
    false,
  );
});

Deno.test("session details fully hydrate inside the appview origin", () => {
  assertEquals(
    shouldHydrateAccountDetails("/account", true, true),
    true,
  );
  assertEquals(
    shouldHydrateAccountDetails("/apps/manage", true, true),
    true,
  );
  assertEquals(
    shouldHydrateAccountDetails("/hosts/example.com/manage", true, true),
    true,
  );
});

Deno.test("session details keep full hydration for dev-only local helpers", () => {
  assertEquals(shouldHydrateAccountDetails("/dev/account-demo", true), true);
});

Deno.test("public immutable media bypasses session database hydration", () => {
  for (
    const path of [
      "/api/atproto/blob",
      "/api/registry/avatar/did%3Aplc%3Aalice",
      "/api/registry/banner/did%3Aplc%3Aalice",
      "/api/registry/og-banner/did%3Aplc%3Aalice",
      "/api/registry/project-og/example.test",
      "/api/registry/screenshot/did%3Aplc%3Aalice/0",
      "/api/registry/icons",
      "/api/registry/icons.zip",
    ]
  ) {
    assertEquals(shouldBypassSessionForPublicMedia("GET", path), true);
    assertEquals(shouldBypassSessionForPublicMedia("HEAD", path), true);
    assertEquals(shouldBypassSessionForPublicMedia("POST", path), false);
  }
  for (
    const path of [
      "/api/me/avatar",
      "/api/registry/icon/did%3Aplc%3Aalice",
      "/api/registry/icon-bw/did%3Aplc%3Aalice",
      "/api/registry/icon-access/request",
      "/api/admin/backfill-og-jpegs",
      "/account",
    ]
  ) {
    assertEquals(shouldBypassSessionForPublicMedia("GET", path), false);
  }
});

async function loginDatabase() {
  const db = createClient({ url: ":memory:" });
  for (
    const sql of [
      "CREATE TABLE app_session (id TEXT PRIMARY KEY, did TEXT, handle TEXT, created_at INTEGER, expires_at INTEGER)",
      "CREATE TABLE oauth_session (did TEXT PRIMARY KEY, value TEXT, expires_at INTEGER)",
      "CREATE TABLE oauth_state (expires_at INTEGER)",
      "CREATE TABLE login_selection_replay (expires_at INTEGER)",
      "CREATE TABLE login_picker_intent (expires_at INTEGER)",
      "CREATE TABLE rate_limit_bucket (reset_at INTEGER)",
      "CREATE TABLE worker_lease (expires_at INTEGER)",
    ]
  ) await db.execute(sql);
  const login = (id: string, did: string, expires: number) =>
    db.execute({
      sql: "INSERT INTO app_session VALUES (?, ?, ?, 0, ?)",
      args: [id, did, did, expires],
    });
  const permit = (did: string, expires: number) =>
    db.execute({
      sql: "INSERT INTO oauth_session VALUES (?, '{}', ?)",
      args: [did, expires],
    });
  const permitted = async () =>
    (await db.execute("SELECT did FROM oauth_session ORDER BY did")).rows
      .map((row) => String(row.did)).join(" ");
  return { db, client: db as unknown as DbClient, login, permit, permitted };
}

Deno.test("logging out everywhere gives up the host's permission", async () => {
  const { db, client, login, permit, permitted } = await loginDatabase();
  try {
    const now = 1_000;
    await login("library", "did:plc:alice", 2_000);
    await login("home", "did:plc:alice", 2_000);
    await login("phone", "did:plc:bob", 2_000);
    await permit("did:plc:alice", 1_500);
    await permit("did:plc:bob", 1_500);

    await endSession(client, "library", now);
    assertEquals(await permitted(), "did:plc:alice did:plc:bob");
    await endSession(client, "home", now);
    assertEquals(await permitted(), "did:plc:bob");
    await endSession(client, "never-existed", now);
    assertEquals(await permitted(), "did:plc:bob");
  } finally {
    db.close();
  }
});

Deno.test("an old login doesn't keep a permission alive", async () => {
  const { db, client, login, permit, permitted } = await loginDatabase();
  try {
    const now = 1_000;
    await login("expired", "did:plc:alice", 500);
    await login("now", "did:plc:alice", 2_000);
    await permit("did:plc:alice", 900);
    await endSession(client, "now", now);
    assertEquals(await permitted(), "");

    // A day later, because the site goes first and tells the host.
    const day = 24 * 60 * 60 * 1000;
    await login("lapsed", "did:plc:bob", 500);
    await permit("did:plc:bob", 900);
    await login("current", "did:plc:carol", day + 2_000);
    await permit("did:plc:carol", 900);
    // Dave's host has just said yes and his login is a moment away.
    await permit("did:plc:dave", day + 4_000);
    await login("today", "did:plc:erin", 500);
    await permit("did:plc:erin", day - 1);
    await runDatabaseMaintenanceForClient(
      db as unknown as Parameters<typeof runDatabaseMaintenanceForClient>[0],
      { now: now + day, postgresBackend: true },
    );
    assertEquals(
      await permitted(),
      "did:plc:carol did:plc:dave did:plc:erin",
    );
  } finally {
    db.close();
  }
});
