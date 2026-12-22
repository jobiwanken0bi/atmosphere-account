import {
  fetchPdsServerDescription,
  parsePdsServerDescription,
  pdsServerDescriptionForAccountHost,
  pdsServerDescriptionForPage,
  warmPdsServerDescriptions,
} from "./pds-server-description.ts";
import { assertRejects } from "jsr:@std/assert@1";

function assertEquals(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

Deno.test("parsePdsServerDescription keeps useful signup and policy facts", () => {
  const parsed = parsePdsServerDescription({
    did: "did:web:pds.example",
    inviteCodeRequired: false,
    phoneVerificationRequired: true,
    availableUserDomains: ["example.social", ".Example.Social", "bad domain"],
    links: {
      privacyPolicy: "https://example.social/privacy#ignored",
      termsOfService: "https://example.social/terms",
    },
    contact: { email: "support@example.social" },
  }, 123);

  assertEquals(parsed, {
    did: "did:web:pds.example",
    availableUserDomains: ["example.social"],
    inviteCodeRequired: false,
    phoneVerificationRequired: true,
    privacyPolicyUrl: "https://example.social/privacy",
    termsOfServiceUrl: "https://example.social/terms",
    contactEmail: "support@example.social",
    checkedAt: 123,
  });
});

Deno.test("parsePdsServerDescription rejects unsafe policy links and control text", () => {
  const parsed = parsePdsServerDescription({
    availableUserDomains: Array.from(
      { length: 105 },
      (_, index) => `host${index}.social`,
    ),
    links: {
      privacyPolicy: "http://127.0.0.1/private",
      termsOfService: "https://user:pass@host.social/terms",
    },
    contact: { email: "support@host.social\nBcc: attacker@evil.com" },
  }, 123);

  assertEquals(parsed?.availableUserDomains.length, 100);
  assertEquals(parsed?.privacyPolicyUrl, null);
  assertEquals(parsed?.termsOfServiceUrl, null);
  assertEquals(parsed?.contactEmail, null);
});

Deno.test("parsePdsServerDescription tolerates partial PDS responses", () => {
  const parsed = parsePdsServerDescription({
    availableUserDomains: [],
  }, 456);

  assertEquals(parsed, {
    did: null,
    availableUserDomains: [],
    inviteCodeRequired: null,
    phoneVerificationRequired: null,
    privacyPolicyUrl: null,
    termsOfServiceUrl: null,
    contactEmail: null,
    checkedAt: 456,
  });
});

Deno.test("Bluesky signup facts do not repeat its incorrect phone requirement", () => {
  const description = parsePdsServerDescription({
    did: "did:web:bsky.social",
    availableUserDomains: [".bsky.social"],
    inviteCodeRequired: false,
    phoneVerificationRequired: true,
  }, 456);

  assertEquals(
    pdsServerDescriptionForAccountHost("bsky.network", description)
      ?.phoneVerificationRequired,
    false,
  );
  assertEquals(
    pdsServerDescriptionForAccountHost("another.host", description)
      ?.phoneVerificationRequired,
    true,
  );
});

Deno.test("a host's own sign-up page decides who can join", () => {
  const description = parsePdsServerDescription({
    did: "did:web:pds.example",
    availableUserDomains: [".example"],
    inviteCodeRequired: true,
  }, 1)!;
  const invite = (host: string, value = description) =>
    pdsServerDescriptionForAccountHost(host, value)?.inviteCodeRequired;
  assertEquals(invite("tangled.org"), false);
  assertEquals(invite("another.host"), true);
  assertEquals(
    invite("grilledcheese.app", { ...description, inviteCodeRequired: false }),
    true,
  );
});

Deno.test("Bluesky's servers don't speak for the hosts that rent them", () => {
  const description = parsePdsServerDescription({
    did: "did:web:goldenear.us-west.host.bsky.network",
    availableUserDomains: [".bsky.social"],
    inviteCodeRequired: true,
  }, 1)!;
  assertEquals(
    pdsServerDescriptionForAccountHost("sprk.so", description),
    null,
  );
  assertEquals(
    pdsServerDescriptionForAccountHost("bsky.network", description),
    description,
  );
});

Deno.test("fetchPdsServerDescription reads describeServer from a normalized PDS endpoint", async () => {
  const seen: string[] = [];
  let redirect: RequestRedirect | undefined;
  const result = await fetchPdsServerDescription("https://pds.example/", {
    checkedAt: 789,
    cacheTtlMs: 0,
    fetchImpl: ((input: URL | Request | string, init?: RequestInit) => {
      seen.push(String(input));
      redirect = init?.redirect;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            did: "did:web:pds.example",
            availableUserDomains: ["pds.example"],
            inviteCodeRequired: true,
          }),
          {
            headers: { "content-type": "application/json" },
          },
        ),
      );
    }) as typeof fetch,
  });

  assertEquals(seen, [
    "https://pds.example/xrpc/com.atproto.server.describeServer",
  ]);
  assertEquals(result?.availableUserDomains, ["pds.example"]);
  assertEquals(result?.inviteCodeRequired, true);
  assertEquals(redirect, "manual");
});

Deno.test("fetchPdsServerDescription obeys an overall abort signal", async () => {
  const controller = new AbortController();
  controller.abort(new DOMException("inventory deadline", "TimeoutError"));
  let fetches = 0;
  await assertRejects(
    () =>
      fetchPdsServerDescription("https://pds.example", {
        signal: controller.signal,
        cacheTtlMs: 0,
        fetchImpl: (() => {
          fetches++;
          return Promise.resolve(new Response("{}"));
        }) as typeof fetch,
      }),
    DOMException,
    "inventory deadline",
  );
  assertEquals(fetches, 0);
});

Deno.test("a zero cache TTL forces a live describeServer security check", async () => {
  let email = "old@example.social";
  const fetchImpl =
    ((_input: URL | Request | string, _init?: RequestInit) =>
      Promise.resolve(
        new Response(JSON.stringify({ contact: { email } }), {
          headers: { "content-type": "application/json" },
        }),
      )) as typeof fetch;

  const first = await fetchPdsServerDescription(
    "https://live-check.example",
    { fetchImpl, checkedAt: 1_000, cacheTtlMs: 60_000 },
  );
  email = "new@example.social";
  const live = await fetchPdsServerDescription(
    "https://live-check.example",
    { fetchImpl, checkedAt: 1_001, cacheTtlMs: 0 },
  );

  assertEquals(first?.contactEmail, "old@example.social");
  assertEquals(live?.contactEmail, "new@example.social");
});

Deno.test("fetchPdsServerDescription refuses redirects, non-JSON, and oversized bodies", async () => {
  const responses = [
    new Response(null, {
      status: 302,
      headers: { location: "http://127.0.0.1/private" },
    }),
    new Response('{"availableUserDomains":[]}', {
      headers: { "content-type": "text/html" },
    }),
    new Response("x".repeat(32_001), {
      headers: { "content-type": "application/json" },
    }),
  ];
  for (const [index, response] of responses.entries()) {
    const result = await fetchPdsServerDescription(
      `https://unsafe${index}.com/path/ignored`,
      {
        cacheTtlMs: 0,
        fetchImpl: (() => Promise.resolve(response)) as typeof fetch,
      },
    );
    assertEquals(result, null);
  }
});

const MINUTE = 60_000;

/** A server whose answers the test controls. */
function pretendServer(answer: () => Promise<unknown> | unknown) {
  const asked: string[] = [];
  const fetchImpl = (async (input: URL | Request | string) => {
    asked.push(new URL(String(input)).host);
    const value = await answer();
    return value === null
      ? new Response("down", { status: 503 })
      : Response.json(value);
  }) as typeof fetch;
  return { asked, fetchImpl };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

Deno.test("a page shows the last answer at once and refreshes it behind the scenes", async () => {
  let did = "did:web:before.example";
  const { asked, fetchImpl } = pretendServer(() => ({ did }));
  const page = (at: number) =>
    pdsServerDescriptionForPage("https://refresh.example", { fetchImpl, at });

  assertEquals((await page(0))?.did, "did:web:before.example");
  did = "did:web:after.example";
  assertEquals((await page(5 * MINUTE))?.did, "did:web:before.example");
  assertEquals(asked.length, 1);

  assertEquals((await page(11 * MINUTE))?.did, "did:web:before.example");
  await settle();
  assertEquals(asked.length, 2);
  assertEquals((await page(12 * MINUTE))?.did, "did:web:after.example");
});

Deno.test("a page keeps the last answer for a day while a server is down", async () => {
  let up = true;
  const { fetchImpl } = pretendServer(() =>
    up ? { did: "did:web:down.example" } : null
  );
  const page = (at: number) =>
    pdsServerDescriptionForPage("https://down.example", { fetchImpl, at });

  await page(0);
  up = false;
  for (const at of [11, 22, 23 * 60]) {
    assertEquals((await page(at * MINUTE))?.did, "did:web:down.example");
    await settle();
  }
  await page(25 * 60 * MINUTE);
  await settle();
  assertEquals(await page(25 * 60 * MINUTE + 1), null);
});

Deno.test("a page doesn't wait long for a server that never answers", async () => {
  let answer = (_: unknown) => {};
  const { asked, fetchImpl } = pretendServer(() =>
    new Promise((resolve) => answer = resolve)
  );
  const page = (at: number) =>
    pdsServerDescriptionForPage("https://slow.example", {
      fetchImpl,
      at,
      waitMs: 5,
    });

  assertEquals(await page(0), null);
  // The same question is still out there, so nobody asks it twice.
  assertEquals(await page(1), null);
  assertEquals(asked.length, 1);
  answer({ did: "did:web:slow.example" });
  await settle();
  await settle();
  assertEquals((await page(2))?.did, "did:web:slow.example");
});

Deno.test("opening the list asks each server once a day at most", async () => {
  const { asked, fetchImpl } = pretendServer(() => ({}));
  const servers = [
    "https://warm-one.example",
    "https://warm-one.example/",
    "https://warm-two.example",
    null,
    "not an address",
  ];
  await warmPdsServerDescriptions(servers, { fetchImpl, at: 0 });
  await warmPdsServerDescriptions(servers, { fetchImpl, at: 30 * MINUTE });
  assertEquals(asked, ["warm-one.example", "warm-two.example"]);
  await warmPdsServerDescriptions(servers, { fetchImpl, at: 25 * 60 * MINUTE });
  assertEquals(asked.length, 4);
});
