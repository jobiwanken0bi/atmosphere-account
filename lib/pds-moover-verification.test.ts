import { deepStrictEqual, rejects, strictEqual } from "node:assert/strict";
import {
  hasPdsMooverVerification,
  loadPdsMooverVerifiedOrigins,
} from "./pds-moover-verification.ts";

const active = {
  hostname: "host.example.com",
  status: "active",
  verified: true,
  hidden: false,
};

Deno.test("only public active rows marked verified by PDS MOOver are included", async () => {
  const requests: URL[] = [];
  const fetchPage: typeof fetch = (input, init) => {
    const url = new URL(String(input));
    requests.push(url);
    strictEqual(init?.redirect, "error");
    return Promise.resolve(
      Response.json(
        url.searchParams.has("cursor")
          ? { pds: [{ ...active, hostname: "other.example.com" }] }
          : {
            pds: [
              active,
              {
                ...active,
                hostname: "unreviewed.example.com",
                verified: false,
              },
              { ...active, hostname: "hidden.example.com", hidden: true },
              { ...active, hostname: "deleted.example.com", status: "deleted" },
              { ...active, hostname: "127.0.0.1" },
            ],
            cursor: "more",
          },
      ),
    );
  };
  const result = await loadPdsMooverVerifiedOrigins(fetchPage);
  deepStrictEqual([...result], [
    "https://host.example.com",
    "https://other.example.com",
  ]);
  strictEqual(requests.length, 2);
  strictEqual(requests[0].searchParams.get("verifiedOnly"), "true");
  strictEqual(requests[0].searchParams.get("activeOnly"), "true");
  strictEqual(requests[1].searchParams.get("cursor"), "more");
});

Deno.test("a failure on any page rejects the partial PDS MOOver directory", async () => {
  const fetchPage: typeof fetch = (input) =>
    Promise.resolve(
      new URL(String(input)).searchParams.has("cursor")
        ? Response.json(null, { status: 503 })
        : Response.json({ pds: [active], cursor: "more" }),
    );
  await rejects(() => loadPdsMooverVerifiedOrigins(fetchPage));
});

Deno.test("PDS MOOver reviews match exact service origins and documented aliases", () => {
  const origins = new Set([
    "https://host.example.com",
    "https://pds.pckt.cafe",
    "https://blacksky.app",
    "https://bsky.social",
  ]);
  for (
    const [host, serviceEndpoint] of [
      ["host.example.com", "https://host.example.com/"],
      ["pckt.cafe", "https://pds.pckt.cafe"],
      ["blacksky.community", "https://blacksky.app"],
      ["bsky.network", "https://bsky.social"],
    ] as const
  ) {
    strictEqual(
      hasPdsMooverVerification({ host, serviceEndpoint }, origins),
      true,
    );
  }
  for (
    const [host, serviceEndpoint] of [
      ["sub.host.example.com", "https://sub.host.example.com"],
      ["other.example.com", "https://host.example.com"],
      ["host.example.com", "https://host.example.com:8443"],
      ["host.example.com", "https://host.example.com/some-path"],
      ["host.example.com", "https://user@host.example.com"],
      ["host.example.com", null],
      ["bsky.network", "https://host.example.com"],
      ["pckt.cafe", "https://pckt.cafe"],
    ] as const
  ) {
    strictEqual(
      hasPdsMooverVerification({ host, serviceEndpoint }, origins),
      false,
    );
  }
});
