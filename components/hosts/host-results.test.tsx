import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import { getMessages } from "../../i18n/messages/index.ts";
import { hostResults } from "./host-results.tsx";

const copy = getMessages("en").hostsDirectory;
const everything = {
  query: "",
  sort: "recommended",
  signupStatus: "all",
} as const;

function draw(props: Partial<Parameters<typeof hostResults>[0]>): string {
  return renderToString(
    hostResults({ view: everything, copy, total: 60, ...props }),
  );
}

Deno.test("the host list says how much there is and how much is showing", () => {
  const html = draw({ rows: <li>Eurosky</li> });
  assertStringIncludes(html, ">60 hosts</h2>");
  assertStringIncludes(html, '<ul class="host-list"><li>Eurosky</li></ul>');
  assertStringIncludes(html, 'href="/hosts?page=2#more" rel="next"');
  assertStringIncludes(html, ">Show 24 More…</a>");
  assertStringIncludes(html, "Showing 24 of 60");
  assertStringIncludes(html, ">Popular</a>");
  assertEquals(html.includes("Clear Search"), false);

  const last = draw({ page: 2 });
  assertStringIncludes(last, ">Show 12 More…</a>");
  assertEquals(draw({ page: 3 }).includes("host-more"), false);
});

Deno.test("a search keeps its filter and order, and can be cleared", () => {
  const html = draw({
    view: { query: "art", sort: "name", signupStatus: "open" },
    total: 2,
  });
  assertStringIncludes(html, "2 hosts match “art”");
  assertStringIncludes(html, 'name="signup" value="open"');
  assertStringIncludes(html, 'name="sort" value="name"');
  assertStringIncludes(
    html,
    '<a href="/hosts?sort=name&amp;signup=open">Clear Search</a>',
  );
  assertStringIncludes(html, 'href="/hosts?q=art&amp;signup=open">Best</a>');
  // One filter and one order are chosen.
  assertEquals(
    [...html.matchAll(/aria-current="true"[^>]*>([^<]+)/g)].map((it) => it[1]),
    ["Open", "A–Z"],
  );
  assertStringIncludes(draw({ total: 1 }), ">1 host</h2>");
  // One host has no order.
  assertEquals(draw({ total: 1 }).includes("Sort hosts"), false);
});

Deno.test("an empty list says why", () => {
  const view = { ...everything, query: "xyz" };
  assertStringIncludes(draw({ view, total: 0 }), "No hosts match “xyz”.");
  assertStringIncludes(draw({ total: 0 }), "No hosts match that.");
  assertStringIncludes(
    draw({ view, total: 3, close: true }),
    "3 hosts close to “xyz”",
  );
  const failed = draw({ view, total: 0, failed: true });
  assertStringIncludes(failed, 'role="alert"');
  assertStringIncludes(failed, copy.loadError);
  assertStringIncludes(failed, 'href="/hosts?q=xyz">Try Again</a>');
});
