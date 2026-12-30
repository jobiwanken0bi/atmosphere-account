import { define } from "../utils.ts";
import { docsPageResponse } from "../components/DocsScreen.tsx";
import { defaultDocsSlug, getDocsPage } from "../lib/platform-docs.ts";

export const handler = define.handlers({
  GET: (ctx) => docsPageResponse(ctx, getDocsPage(defaultDocsSlug)!),
});
