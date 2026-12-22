import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { migrate, withDb } from "./db.ts";
import { loadSession, renewSessionOnce, type SessionData } from "./oauth.ts";
import { releaseWorkerLease, tryAcquireWorkerLease } from "./worker-lease.ts";

const did = "did:plc:renewal";
const login = (token: string, expiresAt: number): SessionData => ({
  did,
  handle: "alice.example",
  pdsUrl: "https://pds.example",
  asIssuer: "https://pds.example",
  accessToken: token,
  refreshToken: `refresh-${token}`,
  expiresAt,
  dpopPrivateJwk: {},
  dpopPublicJwk: {},
});
const save = (session: SessionData) =>
  withDb((c) =>
    c.execute({
      sql: `INSERT INTO oauth_session (did, value, expires_at) VALUES (?, ?, ?)
        ON CONFLICT(did) DO UPDATE SET value = excluded.value`,
      args: [did, JSON.stringify(session), session.expiresAt],
    })
  );
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Behaves like a host: each renewal key works once. */
function host() {
  let calls = 0;
  return {
    calls: () => calls,
    async renew(session: SessionData) {
      calls++;
      await wait(60);
      const renewed = login(`new-${calls}`, Date.now() + 3_600_000);
      assertEquals(session.accessToken, "old");
      await save(renewed);
      return renewed;
    },
  };
}

Deno.test("a login renews once however many requests need it", async (t) => {
  const before = Deno.env.get("TURSO_DATABASE_URL");
  const backend = Deno.env.get("ATMOSPHERE_DB_BACKEND");
  Deno.env.set("ATMOSPHERE_DB_BACKEND", "turso");
  Deno.env.set("TURSO_DATABASE_URL", "file::memory:");
  try {
    await migrate();
    const old = login("old", Date.now() - 1);

    await t.step("on one server", async () => {
      await save(old);
      const fake = host();
      const results = await Promise.all(
        Array.from({ length: 8 }, () => renewSessionOnce(old, fake.renew)),
      );
      assertEquals(fake.calls(), 1);
      assertEquals(new Set(results.map((r) => r?.accessToken)).size, 1);
    });

    await t.step("while another server is renewing it", async () => {
      await save(old);
      const lease = `oauth-refresh:${did}`;
      assertEquals(await tryAcquireWorkerLease(lease, "other", 5_000), true);
      const fake = host();
      const waiting = renewSessionOnce(old, fake.renew);
      await wait(200);
      await save(login("theirs", Date.now() + 3_600_000));
      await releaseWorkerLease(lease, "other");
      assertEquals((await waiting)?.accessToken, "theirs");
      assertEquals(fake.calls(), 0);
    });

    await t.step(
      "and a server that stopped halfway doesn't block it",
      async () => {
        await save(old);
        const lease = `oauth-refresh:${did}`;
        assertEquals(await tryAcquireWorkerLease(lease, "stopped", 100), true);
        const fake = host();
        assertEquals(
          (await renewSessionOnce(old, fake.renew))?.accessToken,
          "new-1",
        );
      },
    );

    await t.step("and a failure leaves the login as it was", async () => {
      await save(old);
      await assertRejects(() =>
        renewSessionOnce(old, () => Promise.reject(new Error("host is down")))
      );
      assertEquals((await loadSession(did))?.accessToken, "old");
      const fake = host();
      await renewSessionOnce(old, fake.renew);
      assertEquals(fake.calls(), 1);
    });
  } finally {
    if (before === undefined) Deno.env.delete("TURSO_DATABASE_URL");
    else Deno.env.set("TURSO_DATABASE_URL", before);
    if (backend === undefined) Deno.env.delete("ATMOSPHERE_DB_BACKEND");
    else Deno.env.set("ATMOSPHERE_DB_BACKEND", backend);
  }
});
