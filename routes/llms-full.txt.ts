import { define } from "../utils.ts";
import { llmsFullText, markdownResponse } from "../lib/docs-markdown.ts";

/** Every docs page in one file. */
export const handler = define.handlers({
  GET: () =>
    markdownResponse(llmsFullText(), {
      contentType: "text/plain; charset=utf-8",
    }),
});
