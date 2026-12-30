import type { Context } from "fresh";
import type { State } from "../utils.ts";
import Nav from "./Nav.tsx";
import Footer from "./Footer.tsx";
import DocsLayout from "./DocsLayout.tsx";
import { buildAccountMenuProps } from "../lib/account-menu-props.ts";
import {
  defaultDocsSlug,
  docsHref,
  type DocsPage,
} from "../lib/platform-docs.ts";
import {
  docsMarkdownPath,
  docsPageMarkdown,
  markdownResponse,
  prefersMarkdown,
} from "../lib/docs-markdown.ts";

/** The page, or the same thing as Markdown for whoever asks for that. */
export async function docsPageResponse(
  ctx: Context<State>,
  page: DocsPage,
): Promise<Response> {
  if (prefersMarkdown(ctx.req.headers.get("accept"))) {
    return markdownResponse(docsPageMarkdown(page), { negotiated: true });
  }
  const { origin } = ctx.url;
  ctx.state.pageMeta = {
    title: page.slug === defaultDocsSlug
      ? "Atmosphere Account Docs"
      : `${page.title} — Atmosphere Account Docs`,
    description: page.description,
    canonicalUrl: new URL(docsHref(page.slug), origin).href,
    markdownUrl: docsMarkdownPath(page.slug),
  };
  const response = await ctx.render(
    <div id="page-top">
      <div class="content-layer">
        <Nav account={buildAccountMenuProps(ctx.state)} />
        <DocsLayout page={page} origin={origin} />
        <Footer variant="compact" />
      </div>
    </div>,
  );
  response.headers.append("vary", "Accept");
  return response;
}
