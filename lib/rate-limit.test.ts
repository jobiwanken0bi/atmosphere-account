import { createClient } from "@libsql/client";
import type { DbClient } from "./db.ts";
import {
  checkDurableRateLimit,
  checkProxyAwareRateLimit,
  checkRateLimit,
  RecentCallers,
  withRateLimit,
} from "./rate-limit.ts";
import {
  createProxyClientKey,
  PROXY_CLIENT_KEY_HEADER,
} from "./proxy-client-key.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`Expected ${e}, got ${a}`);
}

function request(ip: string): Request {
  return new Request("https://atmosphereaccount.com/api/test", {
    headers: { "x-forwarded-for": ip },
  });
}

async function rateLimitDb() {
  const db = createClient({ url: ":memory:" });
  await db.execute(`CREATE TABLE rate_limit_bucket (
    bucket_key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    reset_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`);
  const withDb = async <T>(fn: (c: DbClient) => Promise<T>): Promise<T> =>
    await fn(db as unknown as DbClient);
  return { db, withDb };
}

Deno.test("rate limits are scoped independently", () => {
  const ip = "203.0.113.10";
  const shared = {
    capacity: 2,
    refillMs: 60_000,
    now: 1_000,
  };

  assertEquals(
    checkRateLimit(request(ip), { ...shared, scope: "scope-a" }),
    { ok: true },
  );
  assertEquals(
    checkRateLimit(request(ip), { ...shared, scope: "scope-a" }),
    { ok: true },
  );
  assertEquals(
    checkRateLimit(request(ip), { ...shared, scope: "scope-a" }),
    { ok: false, retryAfter: 60 },
  );
  assertEquals(
    checkRateLimit(request(ip), { ...shared, scope: "scope-b" }),
    { ok: true },
  );
});

Deno.test("rate limit buckets refill over time", () => {
  const ip = "203.0.113.11";
  const scope = "refill-test";
  assertEquals(
    checkRateLimit(request(ip), {
      scope,
      capacity: 1,
      refillMs: 1_000,
      now: 2_000,
    }),
    { ok: true },
  );
  assertEquals(
    checkRateLimit(request(ip), {
      scope,
      capacity: 1,
      refillMs: 1_000,
      now: 2_500,
    }),
    { ok: false, retryAfter: 1 },
  );
  assertEquals(
    checkRateLimit(request(ip), {
      scope,
      capacity: 1,
      refillMs: 1_000,
      now: 3_000,
    }),
    { ok: true },
  );
});

Deno.test("remembered callers stay within the limit, and active ones stay", () => {
  const callers = new RecentCallers<number>(100);
  callers.set("active", 1);
  for (let i = 0; i < 1_000; i++) {
    callers.set(`passing-${i}`, i);
    assertEquals(callers.size <= 100, true);
    if (i % 20 === 0) assertEquals(callers.get("active"), 1);
  }
  assertEquals(callers.get("active"), 1);
  assertEquals(callers.get("passing-0"), undefined);
});

Deno.test("a flood of new callers stays quick and doesn't let a refused one back in", () => {
  const options = { scope: "flood-test", capacity: 1, now: 6_000 };
  const refused = request("203.0.113.14");
  checkRateLimit(refused, options);
  const started = performance.now();
  for (let i = 0; i < 120_000; i++) {
    const from = `10.${i >> 16}.${(i >> 8) & 255}.${i & 255}`;
    assertEquals(checkRateLimit(request(from), options), { ok: true });
    if (i % 1_000 === 0) {
      assertEquals(checkRateLimit(refused, options).ok, false);
    }
  }
  const elapsed = performance.now() - started;
  if (elapsed > 15_000) throw new Error(`took ${Math.round(elapsed)}ms`);
});

Deno.test("rate limits ignore invalid numeric options", () => {
  assertEquals(
    checkRateLimit(request("203.0.113.13"), {
      scope: "invalid-options-test",
      capacity: Number.NaN,
      refillMs: Number.NaN,
      now: 5_000,
    }),
    { ok: true },
  );
});

Deno.test("an account's limit follows it, and isn't shared by its neighbours", async () => {
  const take = async (address: string, account: string) =>
    (await checkProxyAwareRateLimit(request(address), {
      scope: "test-account",
      account,
      capacity: 1,
    })).ok;
  assertEquals(await take("203.0.113.1", "did:plc:one"), true);
  assertEquals(await take("203.0.113.2", "did:plc:one"), false);
  assertEquals(await take("203.0.113.1", "did:plc:two"), true);
});

Deno.test("withRateLimit returns retry-after on 429", async () => {
  const handler = withRateLimit(
    (_ctx: { req: Request }) => new Response("ok"),
    {
      scope: "wrapper-test",
      capacity: 1,
      refillMs: 2_000,
      now: 4_000,
    },
  );
  const ctx = { req: request("203.0.113.12") };

  assertEquals((await handler(ctx)).status, 200);
  const limited = await handler(ctx);
  assertEquals(limited.status, 429);
  assertEquals(limited.headers.get("retry-after"), "2");
});

Deno.test("durable rate limits share fixed-window buckets", async () => {
  const { withDb } = await rateLimitDb();
  const opts = {
    scope: "durable-window-test",
    capacity: 2,
    refillMs: 60_000,
    keySecret: "test-secret",
    withDb,
  };
  const req = request("203.0.113.20");

  assertEquals(
    await checkDurableRateLimit(req, { ...opts, now: 1_000 }),
    { ok: true },
  );
  assertEquals(
    await checkDurableRateLimit(req, { ...opts, now: 2_000 }),
    { ok: true },
  );
  assertEquals(
    await checkDurableRateLimit(req, { ...opts, now: 3_000 }),
    { ok: false, retryAfter: 58 },
  );
  assertEquals(
    await checkDurableRateLimit(req, { ...opts, now: 61_000 }),
    { ok: true },
  );
});

Deno.test("once refused, a caller stays off the database until the limit resets", async () => {
  const { withDb } = await rateLimitDb();
  let queries = 0;
  const at = (now: number) =>
    checkDurableRateLimit(request("203.0.113.41"), {
      scope: "refused-test",
      capacity: 1,
      refillMs: 60_000,
      keySecret: "test-secret",
      withDb: (fn) => {
        queries++;
        return withDb(fn);
      },
      now,
    });
  assertEquals(await at(1_000), { ok: true });
  assertEquals(await at(2_000), { ok: false, retryAfter: 59 });
  assertEquals(queries, 2);
  for (let i = 0; i < 1_000; i++) {
    assertEquals(await at(31_000), { ok: false, retryAfter: 30 });
  }
  assertEquals(queries, 2);
  assertEquals(await at(61_000), { ok: true });
  assertEquals(queries, 3);
});

Deno.test("requests at the same moment are each counted once", async () => {
  const { withDb } = await rateLimitDb();
  const results = await Promise.all(
    Array.from(
      { length: 40 },
      () =>
        checkDurableRateLimit(request("203.0.113.40"), {
          scope: "same-moment-test",
          capacity: 25,
          refillMs: 60_000,
          keySecret: "test-secret",
          withDb,
          now: 1_000,
        }),
    ),
  );
  assertEquals(results.filter((result) => result.ok).length, 25);
});

Deno.test("durable rate limit bucket keys do not store raw IP addresses", async () => {
  const { db, withDb } = await rateLimitDb();
  await checkDurableRateLimit(request("203.0.113.21"), {
    scope: "privacy-key-test",
    capacity: 1,
    refillMs: 60_000,
    keySecret: "test-secret",
    withDb,
    now: 1_000,
  });
  const key = String(
    (await db.execute("SELECT bucket_key FROM rate_limit_bucket")).rows[0]
      .bucket_key,
  );
  assertEquals(key.startsWith("privacy-key-test:"), true);
  assertEquals(key.includes("203.0.113.21"), false);
});

Deno.test("durable limits share a verified edge identity across proxy hops", async () => {
  const now = Date.now();
  const signingSecret = "proxy-signing-secret";
  const token = await createProxyClientKey(
    new Headers({ "x-forwarded-for": "203.0.113.30" }),
    {
      now,
      identitySecret: "proxy-identity-secret",
      signingSecret,
    },
  );
  const proxiedRequest = (railwayAddress: string) =>
    new Request("https://appview.example/oauth/login", {
      headers: {
        "x-forwarded-for": railwayAddress,
        [PROXY_CLIENT_KEY_HEADER]: token,
      },
    });
  const { withDb } = await rateLimitDb();
  const options = {
    scope: "proxy-identity-test",
    capacity: 1,
    refillMs: 60_000,
    keySecret: "bucket-secret",
    proxySigningSecret: signingSecret,
    withDb,
    now,
  };

  assertEquals(
    await checkDurableRateLimit(
      proxiedRequest("198.51.100.1"),
      options,
    ),
    { ok: true },
  );
  assertEquals(
    await checkDurableRateLimit(
      proxiedRequest("198.51.100.2"),
      options,
    ),
    { ok: false, retryAfter: 60 },
  );
});

Deno.test("durable rate limits fall back to memory if DB is unavailable", async () => {
  const result = await checkDurableRateLimit(request("203.0.113.22"), {
    scope: "durable-fallback-test",
    capacity: 1,
    refillMs: 60_000,
    keySecret: "test-secret",
    withDb: () => Promise.reject(new Error("db unavailable")),
    now: 1_000,
  });
  assertEquals(result, { ok: true });
});
