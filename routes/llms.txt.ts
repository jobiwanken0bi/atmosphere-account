import { define } from "../utils.ts";
import { llmsText, markdownResponse } from "../lib/docs-markdown.ts";

/** A list of the docs for agents, as described at llmstxt.org. */
export const handler = define.handlers({
  GET: () =>
    markdownResponse(llmsText(), { contentType: "text/plain; charset=utf-8" }),
});
