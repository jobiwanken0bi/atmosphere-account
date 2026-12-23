/** The docs as Markdown, for coding agents and anyone who'd rather read text. */
import {
  type DocsBlock,
  docsHref,
  type DocsPage,
  docsPages,
  groupedDocsPages,
} from "./platform-docs.ts";
import { siteOrigin } from "./env.ts";

export function docsMarkdownPath(slug: string): string {
  return `${docsHref(slug)}.md`;
}

export function docsPageMarkdown(page: DocsPage, site = siteOrigin()): string {
  return `${pageBody(page, site)}

---

All docs: ${site}/llms.txt
`;
}

/** What there is to read, in the shape of llmstxt.org. */
export function llmsText(site = siteOrigin()): string {
  const groups = groupedDocsPages().map(({ group, pages }) =>
    `## ${group}

${
      pages.map((page) =>
        `- [${page.title}](${site}${
          docsMarkdownPath(page.slug)
        }): ${page.description}`
      ).join("\n")
    }`
  );
  return `# Atmosphere Account

> Login with Atmosphere is a shared account picker for apps built on AT Protocol, the open network behind Bluesky. Someone picks one of their accounts, then the app logs them in with its own AT Protocol OAuth.

- To add login to an app, read [Add Login with Atmosphere](${site}/docs/atmosphere-login.md). It has a complete server, checks to run and the rules that matter.
- The picker says which account someone chose, not that it's theirs. Never create a session from its answer: finish the app's own OAuth first.
- It works on \`http://127.0.0.1\` with nothing to register. A public app must be registered first, and a person has to do that.
- Everything in one file: ${site}/llms-full.txt

${groups.join("\n\n")}
`;
}

export function llmsFullText(site = siteOrigin()): string {
  return `${
    docsPages.map((page) => pageBody(page, site)).join("\n\n---\n\n")
  }\n`;
}

/** Whether this request asks for Markdown by name, at least as much as for a
 * web page. Browsers never do. */
export function prefersMarkdown(accept: string | null): boolean {
  const weights = new Map<string, number>();
  for (const part of (accept ?? "").toLowerCase().split(",")) {
    const [type, ...params] = part.split(";").map((value) => value.trim());
    const q = params.find((param) => param.startsWith("q="))?.slice(2);
    weights.set(type, q === undefined ? 1 : Number(q) || 0);
  }
  const markdown = weights.get("text/markdown") ?? 0;
  return markdown > 0 && markdown >= (weights.get("text/html") ?? 0);
}

export function markdownResponse(
  body: string,
  { status = 200, canonical, negotiated = false, contentType }: {
    status?: number;
    /** The web page this is a copy of. */
    canonical?: string;
    /** Served at the page's own address, so no cache may give it to a browser. */
    negotiated?: boolean;
    contentType?: string;
  } = {},
): Response {
  const headers = new Headers({
    "content-type": contentType ?? "text/markdown; charset=utf-8",
    "cache-control": negotiated || status !== 200
      ? "private, no-store"
      : "public, max-age=300",
  });
  if (canonical) headers.set("link", `<${canonical}>; rel="canonical"`);
  if (negotiated) headers.set("vary", "Accept");
  return new Response(body, { status, headers });
}

/** A guessed address gets the list of real ones, not somebody else's page. */
export function missingDocsMarkdown(site = siteOrigin()): string {
  return `# Page not found

There's no docs page at this address. These are the ones that exist.

${llmsText(site)}`;
}

function pageBody(page: DocsPage, site: string): string {
  const parts = [
    `# ${page.title}`,
    inline(page.description, site),
    `Web page: ${site}${docsHref(page.slug)}`,
  ];
  for (const section of page.sections) {
    parts.push(`## ${section.title}`);
    if (section.intro) parts.push(inline(section.intro, site));
    parts.push(
      ...section.blocks.map((block) => blockMarkdown(block, page, site)),
    );
  }
  return parts.join("\n\n");
}

function blockMarkdown(
  block: DocsBlock,
  page: DocsPage,
  site: string,
): string {
  const text = (value: string) => inline(value, site);
  switch (block.type) {
    case "paragraph":
      return text(block.body);
    case "callout":
      return `> **${block.title}.** ${text(block.body)}`;
    case "code": {
      const fence = "```";
      return `${
        block.caption ? `${block.caption}:\n\n` : ""
      }${fence}${block.language}\n${block.code}\n${fence}`;
    }
    case "list":
      return block.items.map((item) => `- ${text(item)}`).join("\n");
    case "checklist":
      return block.items.map((item) => `- [ ] ${text(item)}`).join("\n");
    case "cards":
      return block.items.map((item) =>
        `- ${text(`[${item.title}](${item.href}): ${item.body}`)}`
      ).join("\n");
    case "steps":
      return block.items.map((item, index) =>
        `${index + 1}. **${item.title}.** ${text(item.body)}`
      ).join("\n");
    case "table": {
      const row = (cells: string[]) =>
        `| ${
          cells.map((cell) => text(cell).replaceAll("|", "\\|")).join(" | ")
        } |`;
      return [
        row(block.columns),
        row(block.columns.map(() => "---")),
        ...block.rows.map(row),
      ].join("\n");
    }
    case "endpoint": {
      const url = block.path.startsWith("/") ? site + block.path : block.path;
      return `\`${block.method} ${url}\`: ${text(block.body)}`;
    }
    case "iconDownloads":
      return `[Download them all](${site}/api/registry/icons.zip), or choose one on ${site}${
        docsHref(page.slug)
      }.`;
    case "atmosphereLoginConsole":
      return `This one needs a browser: ${site}${
        docsHref(page.slug)
      }#test-console`;
  }
}

/** Whole addresses, and the Markdown copy of every docs page. */
function inline(text: string, site: string): string {
  return text.replaceAll(
    /\]\((\/[^)#]*)(#[^)]*)?\)/g,
    (_, path: string, hash = "") => {
      const page = docsPages.find(({ slug }) => docsHref(slug) === path);
      return `](${site}${page ? docsMarkdownPath(page.slug) : path}${hash})`;
    },
  );
}
