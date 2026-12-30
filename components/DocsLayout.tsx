import type { DocsBlock, DocsPage } from "../lib/platform-docs.ts";
import { docsHref, docsPages, groupedDocsPages } from "../lib/platform-docs.ts";
import { docsMarkdownPath } from "../lib/docs-markdown.ts";
import AtmosphereLoginConsole from "../islands/AtmosphereLoginConsole.tsx";
import SvgIconDownloads from "../islands/SvgIconDownloads.tsx";

export default function DocsLayout(
  { page, origin }: { page: DocsPage; origin: string },
) {
  return (
    <section class="page page-screen">
      <div class="docs-shell">
        <aside class="docs-sidebar" aria-label="Docs navigation">
          <div class="docs-sidebar-top">
            <a href="/docs" class="docs-sidebar-home">Docs</a>
            <div class="docs-rail-controls" hidden>
              {["Previous", "Next"].map((direction, index) => (
                <button
                  key={direction}
                  type="button"
                  aria-label={`${direction} documentation links`}
                  aria-controls="docs-nav"
                  data-docs-scroll={index ? 1 : -1}
                >
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                    aria-hidden="true"
                  >
                    <path d={index ? "M6 3l5 5-5 5" : "m10 3-5 5 5 5"} />
                  </svg>
                </button>
              ))}
            </div>
          </div>
          <nav id="docs-nav" class="docs-nav" aria-label="Documentation">
            {groupedDocsPages().map((group) => (
              <div class="docs-nav-group" key={group.group}>
                <p class="list-title">{group.group}</p>
                <div class="list">
                  {group.pages.map((item) => {
                    const active = item.slug === page.slug;
                    return (
                      <a
                        key={item.slug}
                        href={docsHref(item.slug)}
                        class="cell"
                        aria-current={active ? "page" : undefined}
                      >
                        {item.navTitle}
                      </a>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        <main id="main-content" class="docs-main">
          <header class="docs-hero">
            <h1>{page.title}</h1>
            <p>{page.description}</p>
            {(page.primaryCta || page.secondaryCta) && (
              <div class="docs-hero-actions">
                {page.primaryCta && (
                  <a
                    href={page.primaryCta.href}
                    class="gel"
                  >
                    {page.primaryCta.label}
                  </a>
                )}
                {page.secondaryCta && (
                  <a
                    href={page.secondaryCta.href}
                    class="gel gel-silver"
                  >
                    {page.secondaryCta.label}
                  </a>
                )}
              </div>
            )}
            <div class="docs-tools">
              <button
                type="button"
                data-docs-copy-page={docsMarkdownPath(page.slug)}
              >
                Copy Page
              </button>
              <a href={docsMarkdownPath(page.slug)}>Markdown</a>
              {page.slug !== "agents" && (
                <a href="/docs/agents">Use a Coding Agent</a>
              )}
              <span class="sr-only" role="status" data-docs-copy-status />
            </div>
          </header>

          <div class="docs-content-grid">
            <article class="docs-content">
              {page.sections.map((section) => (
                <section id={section.id} class="docs-section" key={section.id}>
                  <h2>{section.title}</h2>
                  {section.intro && (
                    <p class="docs-section-intro">
                      <InlineText text={section.intro} />
                    </p>
                  )}
                  <div class="docs-blocks">
                    {section.blocks.map((block, index) => (
                      <DocsBlockView
                        block={block}
                        origin={origin}
                        key={`${section.id}-${index}`}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </article>

            <details class="docs-toc" open>
              <summary class="docs-toc-summary">On this page</summary>
              <div class="docs-toc-links">
                {page.sections.map((section) => (
                  <a href={`#${section.id}`} key={section.id}>
                    {section.title}
                  </a>
                ))}
              </div>
            </details>
          </div>

          <nav class="docs-next-prev" aria-label="Docs pages">
            {previousPage(page)
              ? (
                <a
                  href={docsHref(previousPage(page)!.slug)}
                  class="docs-page-link docs-page-link--previous"
                >
                  <span>
                    Previous
                    {previousPage(page)!.group !== page.group &&
                      ` · ${previousPage(page)!.group}`}
                  </span>
                  <strong>{previousPage(page)!.navTitle}</strong>
                </a>
              )
              : <span class="docs-page-link-placeholder" aria-hidden="true" />}
            {nextPage(page)
              ? (
                <a
                  href={docsHref(nextPage(page)!.slug)}
                  class="docs-page-link docs-page-link--next"
                >
                  <span>
                    Next
                    {nextPage(page)!.group !== page.group &&
                      ` · ${nextPage(page)!.group}`}
                  </span>
                  <strong>{nextPage(page)!.navTitle}</strong>
                </a>
              )
              : <span class="docs-page-link-placeholder" aria-hidden="true" />}
          </nav>
        </main>
      </div>
    </section>
  );
}

function DocsBlockView(
  { block, origin }: { block: DocsBlock; origin: string },
) {
  switch (block.type) {
    case "paragraph":
      return (
        <p class="docs-paragraph">
          <InlineText text={block.body} />
        </p>
      );
    case "callout":
      return (
        <div class="notepad docs-note">
          <strong>{block.title}</strong>
          <p>
            <InlineText text={block.body} />
          </p>
        </div>
      );
    case "code":
      return (
        <figure
          class={block.wrap ? "docs-code docs-code--wrap" : "docs-code"}
          data-docs-code
        >
          <figcaption>
            <span>{block.caption ?? block.language.toUpperCase()}</span>
            <button
              type="button"
              class="gel gel-slate gel-sm"
              data-docs-copy
              aria-label={`Copy ${block.caption ?? block.language} code`}
            >
              Copy
            </button>
            <span class="sr-only" role="status" data-docs-copy-status />
          </figcaption>
          <pre
            tabIndex={0}
            role="region"
            aria-label={`${block.caption ?? block.language} code example`}
          ><code>{block.code}</code></pre>
        </figure>
      );
    case "list":
      return (
        <ul class="docs-list">
          {block.items.map((item) => (
            <li key={item}>
              <InlineText text={item} />
            </li>
          ))}
        </ul>
      );
    case "checklist":
      return (
        <ul class="docs-checklist">
          {block.items.map((item) => (
            <li key={item}>
              <span>
                <InlineText text={item} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "cards":
      return <DocsLinks items={block.items} />;
    case "steps":
      return <DocsSteps items={block.items} />;
    case "table":
      return (
        <div
          class="list docs-table-wrap"
          tabIndex={0}
          role="region"
          aria-label={`Table: ${block.columns.join(", ").replaceAll("`", "")}`}
        >
          <table class="docs-table">
            <thead>
              <tr>
                {block.columns.map((column) => (
                  <th key={column}>
                    <InlineText text={column} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((cell, index) => (
                    <td
                      key={cell}
                      data-label={(block.columns[index] ?? "").replaceAll(
                        "`",
                        "",
                      )}
                    >
                      <InlineText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "endpoint":
      return (
        <div class="list docs-endpoint">
          <div>
            <span>{block.method}</span>
            <code>{block.path}</code>
          </div>
          <p>
            <InlineText text={block.body} />
          </p>
        </div>
      );
    case "iconDownloads":
      return (
        <div class="docs-icon-downloads">
          <SvgIconDownloads />
        </div>
      );
    case "atmosphereLoginConsole":
      return <AtmosphereLoginConsole defaultOrigin={origin} />;
  }
}

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;

function InlineText({ text }: { text: string }) {
  return (
    <>
      {text.split(INLINE).filter(Boolean).map((part, index) => {
        const key = `${part}-${index}`;
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) return <a href={link[2]} key={key}>{link[1]}</a>;
        if (/^\*\*.+\*\*$/.test(part)) {
          return <strong key={key}>{part.slice(2, -2)}</strong>;
        }
        return /^`.+`$/.test(part)
          ? (
            <code class="docs-inline-code" key={key} translate={false}>
              {part.slice(1, -1)}
            </code>
          )
          : part;
      })}
    </>
  );
}

function DocsLinks(
  { items }: {
    items: { href: string; title: string; body: string }[];
  },
) {
  return (
    <div class="list">
      {items.map((item) => (
        <a href={item.href} class="cell cell-go" key={item.href}>
          <span class="cell-main">
            {item.title}
            <small>
              <InlineText text={item.body} />
            </small>
          </span>
        </a>
      ))}
    </div>
  );
}

function DocsSteps({ items }: { items: { title: string; body: string }[] }) {
  return (
    <ol class="list docs-steps">
      {items.map((item) => (
        <li class="cell" key={item.title}>
          <span class="cell-main">
            {item.title}
            <small>
              <InlineText text={item.body} />
            </small>
          </span>
        </li>
      ))}
    </ol>
  );
}

function previousPage(page: DocsPage): DocsPage | null {
  const index = docsPages.findIndex((item) => item.slug === page.slug);
  return index > 0 ? docsPages[index - 1] : null;
}

function nextPage(page: DocsPage): DocsPage | null {
  const index = docsPages.findIndex((item) => item.slug === page.slug);
  return index >= 0 && index < docsPages.length - 1
    ? docsPages[index + 1]
    : null;
}
