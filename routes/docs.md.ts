import { define } from "../utils.ts";
import {
  defaultDocsSlug,
  docsHref,
  getDocsPage,
} from "../lib/platform-docs.ts";
import { docsPageMarkdown, markdownResponse } from "../lib/docs-markdown.ts";
import { siteOrigin } from "../lib/env.ts";

export const handler = define.handlers({
  GET: () =>
    markdownResponse(docsPageMarkdown(getDocsPage(defaultDocsSlug)!), {
      canonical: siteOrigin() + docsHref(defaultDocsSlug),
    }),
});
