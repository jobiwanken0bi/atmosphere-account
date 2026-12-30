import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { HttpError } from "fresh";
import { handler as overview } from "../docs.tsx";
import { handler as overviewMarkdown } from "../docs.md.ts";
import { handler as list } from "../llms.txt.ts";
import { handler as everything } from "../llms-full.txt.ts";
import { handler as page } from "./[slug].tsx";
import { MOVED_DOCS } from "../../lib/platform-docs.ts";

const BROWSER =
  "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

/** Asks for a page the way a browser or an agent would. */
async function get(
  handlers: { GET?: unknown },
  slug = "",
  accept = BROWSER,
): Promise<
  {
    response: Response;
    text: string;
    state: { pageMeta?: { markdownUrl?: string } };
  }
> {
  const state: { pageMeta?: { markdownUrl?: string } } = {};
  const ctx = {
    params: { slug },
    state,
    url: new URL(`https://atmosphereaccount.com/docs/${slug}`),
    req: new Request("https://atmosphereaccount.com/", { headers: { accept } }),
    render: () =>
      Promise.resolve(
        new Response("<!DOCTYPE html>", {
          headers: { "content-type": "text/html" },
        }),
      ),
  };
  const response = await (handlers.GET as (ctx: unknown) => Promise<Response>)(
    ctx,
  );
  return { response, text: await response.text(), state };
}

Deno.test("a docs page is a web page for browsers and Markdown for agents", async () => {
  for (const [handlers, slug] of [[overview, ""], [page, "nextjs"]] as const) {
    const web = await get(handlers, slug);
    assertStringIncludes(web.text, "<!DOCTYPE html>");
    // A cache that keeps the web page mustn't give it to an agent.
    assertStringIncludes(web.response.headers.get("vary")!, "Accept");
    assert(web.state.pageMeta?.markdownUrl?.endsWith(".md"));

    const agent = await get(handlers, slug, "text/markdown, */*");
    assertStringIncludes(
      agent.response.headers.get("content-type")!,
      "text/markdown",
    );
    // Nor may one that ignores `Vary` keep the Markdown for browsers.
    assertEquals(
      agent.response.headers.get("cache-control"),
      "private, no-store",
    );
    assert(agent.text.startsWith("# "));
  }
});

Deno.test("adding .md gets the Markdown whatever was asked for", async () => {
  for (
    const [handlers, slug, web] of [
      [overviewMarkdown, "", "/docs"],
      [page, "nextjs.md", "/docs/nextjs"],
    ] as const
  ) {
    const { response, text } = await get(handlers, slug);
    assertEquals(response.status, 200);
    assert(text.startsWith("# "));
    assertStringIncludes(response.headers.get("link")!, `${web}>; rel="canon`);
  }
  assert((await get(list)).text.startsWith("# Atmosphere Account"));
  assertStringIncludes((await get(everything)).text, "createAtmosphereLogin");
});

Deno.test("moved docs pages send people and agents to the new one", async () => {
  for (const [slug, to] of Object.entries(MOVED_DOCS)) {
    for (const ending of ["", ".md"]) {
      const { response } = await get(page, slug + ending);
      assertEquals(response.status, 308);
      assertEquals(response.headers.get("location"), to + ending);
    }
  }
});

Deno.test("a docs page that doesn't exist says so, and lists the ones that do", async () => {
  for (
    const [slug, accept] of [
      ["made-up.md", "*/*"],
      ["made-up", "text/markdown"],
      ["constructor.md", "*/*"],
    ]
  ) {
    const { response, text } = await get(page, slug, accept);
    assertEquals(response.status, 404, slug);
    assertStringIncludes(text, "/docs/atmosphere-login.md");
  }
  const error = await get(page, "made-up").catch((error) => error);
  assert(error instanceof HttpError && error.status === 404);
});
