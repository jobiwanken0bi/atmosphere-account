import { HttpError } from "fresh";
import { define } from "../../utils.ts";
import { docsPageResponse } from "../../components/DocsScreen.tsx";
import {
  defaultDocsSlug,
  docsHref,
  getDocsPage,
  MOVED_DOCS,
} from "../../lib/platform-docs.ts";
import {
  docsPageMarkdown,
  markdownResponse,
  missingDocsMarkdown,
  prefersMarkdown,
} from "../../lib/docs-markdown.ts";
import { siteOrigin } from "../../lib/env.ts";

/** A docs page, or its Markdown copy when the address ends in `.md`. */
export const handler = define.handlers({
  GET(ctx) {
    const [, slug, ending] = ctx.params.slug.match(/^(.*?)(\.md)?$/)!;
    const moved = Object.hasOwn(MOVED_DOCS, slug)
      ? MOVED_DOCS[slug]
      : slug === defaultDocsSlug
      ? docsHref(slug)
      : null;
    if (moved) {
      return new Response(null, {
        status: 308,
        headers: { location: moved + (ending ?? "") },
      });
    }
    const page = getDocsPage(slug);
    if (page && ending) {
      return markdownResponse(docsPageMarkdown(page), {
        canonical: siteOrigin() + docsHref(slug),
      });
    }
    if (page) return docsPageResponse(ctx, page);
    if (ending || prefersMarkdown(ctx.req.headers.get("accept"))) {
      return markdownResponse(missingDocsMarkdown(), { status: 404 });
    }
    throw new HttpError(404);
  },
});
