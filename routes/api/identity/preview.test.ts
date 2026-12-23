import { assertEquals } from "jsr:@std/assert@1";
import {
  handler,
  parsePreviewActorForTest,
  resolvedPreviewMatch,
  searchPreviewActorsForTest,
} from "./preview.ts";

Deno.test("identity preview drops malformed identities and unsafe avatar URLs", () => {
  assertEquals(
    parsePreviewActorForTest({
      did: "not-a-did",
      handle: "valid.example",
    }),
    null,
  );
  const actor = parsePreviewActorForTest({
    did: "did:plc:test",
    handle: "User.Example",
    displayName: "x".repeat(300),
    avatar: "http://127.0.0.1/private",
  });
  assertEquals(actor?.handle, "user.example");
  assertEquals(actor?.displayName?.length, 256);
  assertEquals(actor?.avatarUrl, undefined);
});

Deno.test("identity preview refuses redirects and oversized search responses", async () => {
  const originalFetch = globalThis.fetch;
  try {
    let redirectMode = true;
    globalThis.fetch =
      ((_input: string | URL | Request, init?: RequestInit) => {
        if (init?.redirect !== "manual") {
          throw new Error("search request followed redirects");
        }
        return Promise.resolve(
          redirectMode
            ? new Response(null, { status: 302 })
            : Response.json({ actors: [], padding: "x".repeat(300_000) }),
        );
      }) as typeof fetch;

    for (const mode of [true, false]) {
      redirectMode = mode;
      let rejected = false;
      try {
        await searchPreviewActorsForTest("example");
      } catch {
        rejected = true;
      }
      assertEquals(rejected, true);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("only resolved, recognized endpoints can supply sign-in branding", () => {
  const identity = { did: "did:plc:test", handle: "custom.example" };
  assertEquals(
    resolvedPreviewMatch({ ...identity, pdsUrl: "https://bsky.social" }),
    {
      ...identity,
      accountHost: { host: "bsky.network", displayName: "Bluesky" },
    },
  );
  for (
    const pdsUrl of [
      "https://unknown.example",
      "https://bsky.social.example",
      "https://bsky.social/untrusted",
    ]
  ) {
    const match = resolvedPreviewMatch({
      ...identity,
      handle: "alice.bsky.social",
      pdsUrl,
    });
    assertEquals(match.accountHost, null);
    assertEquals("pdsUrl" in match, false);
  }
  assertEquals(
    parsePreviewActorForTest({
      ...identity,
      accountHost: { displayName: "Bluesky" },
    })?.accountHost,
    undefined,
  );
});

const look = (query: string) => {
  const url = new URL("https://atmosphereaccount.com/api/identity/preview");
  url.searchParams.set("handle", query);
  return (handler as unknown as {
    GET(ctx: { req: Request; url: URL }): Promise<Response>;
  }).GET({ url, req: new Request(url) }).then((response) => response.json());
};

Deno.test("people typing the same thing share one search, and a busy search is left alone", async () => {
  const originalFetch = globalThis.fetch;
  let searches = 0;
  let busy = false;
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("app.bsky.actor.searchActors")) {
      searches++;
      return Promise.resolve(
        busy ? new Response(null, { status: 429 }) : Response.json({
          actors: [{ did: "did:plc:maya", handle: "maya.example" }],
        }),
      );
    }
    if (url.startsWith("https://cloudflare-dns.com/")) {
      return Promise.resolve(Response.json({
        Answer: [{ data: '"did=did:plc:exact"' }],
      }));
    }
    if (url === "https://plc.directory/did:plc:exact") {
      return Promise.resolve(Response.json({
        id: "did:plc:exact",
        alsoKnownAs: ["at://exact.example"],
        service: [{
          id: "#atproto_pds",
          type: "AtprotoPersonalDataServer",
          serviceEndpoint: "https://pds.example",
        }],
      }));
    }
    return Promise.resolve(Response.json({}, { status: 400 }));
  }) as typeof fetch;
  try {
    const all = await Promise.all(
      Array.from({ length: 100 }, (_, i) => look(i % 2 ? "may" : "MAY")),
    );
    assertEquals(searches, 1);
    assertEquals(all[99].matches[0].handle, "maya.example");

    busy = true;
    assertEquals((await look("nobody")).found, false);
    const exact = await look("exact.example");
    assertEquals(exact.matches[0].did, "did:plc:exact");
    assertEquals(searches, 2);
    // What's already known still answers.
    assertEquals((await look("may")).found, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
