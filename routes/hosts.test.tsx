import { assertEquals } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import type { VNode } from "preact";
import { observeAccountHost } from "../lib/account-hosts.ts";
import { migrate, withDb } from "../lib/db.ts";
import { type HostSearchText, searchHosts } from "../lib/host-search.ts";
import HostsPage from "./hosts.tsx";

const page = HostsPage as unknown as (ctx: unknown) => Promise<VNode>;

async function hostsPage(search = ""): Promise<string> {
  const url = new URL(`https://atmosphereaccount.com/hosts${search}`);
  return renderToString(
    await page({
      url,
      req: new Request(url),
      state: { locale: "en", user: null, rememberedAccounts: [] },
    }),
  );
}

Deno.test("the whole host list brings along what it can be searched by", async () => {
  const before = Deno.env.get("TURSO_DATABASE_URL");
  Deno.env.set("TURSO_DATABASE_URL", "file::memory:");
  try {
    await migrate();
    for (let i = 1; i <= 30; i++) {
      await observeAccountHost(`https://pds.host-${i}.org`);
    }
    await withDb((c) =>
      c.execute({
        sql: `UPDATE account_host SET source = 'seeded',
          service_endpoint = NULL, observed_active_account_count = 1,
          last_indexed_account_at = ?, public_intent_evidence_json = ?
          WHERE host LIKE 'pds.host-%'`,
        args: [
          Date.now(),
          JSON.stringify({ availableUserDomains: [".short.example"] }),
        ],
      })
    );

    const first = await hostsPage();
    assertEquals(first.match(/<li class="host-row"/g)?.length, 24);
    assertEquals(first.includes("data-search"), false);
    // Someone who searched already has their answer.
    assertEquals((await hostsPage("?q=host-7")).includes("data-search"), false);

    const all = await hostsPage("?page=999");
    const listed = [...all.matchAll(/data-search="([^"]+)"/g)].map(
      ([, text]) => JSON.parse(text.replaceAll("&quot;", '"')),
    ) as HostSearchText[];
    assertEquals(listed.length, 30);
    const find = (query: string) =>
      searchHosts(listed, query, (text) => text).hosts
        .map(({ domains }) => domains[0]);
    assertEquals(find("@you.pds.host-7.org"), ["pds.host-7.org"]);
    assertEquals(find("short.example").length, 30);
  } finally {
    if (before === undefined) Deno.env.delete("TURSO_DATABASE_URL");
    else Deno.env.set("TURSO_DATABASE_URL", before);
  }
});
