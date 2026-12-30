import { loginDocsPages } from "./docs-login-pages.ts";
import { hostDocsPages } from "./docs-host-pages.ts";
import { referenceDocsPages } from "./docs-reference-pages.ts";
import { loginOrigin, siteOrigin } from "./env.ts";

/**
 * The docs, as data. The website and the Markdown that agents read
 * (`docs-markdown.ts`) are both made from it.
 *
 * Text can use `code`, **bold** and [links](/docs/reference).
 */
export type DocsBlock =
  | { type: "paragraph"; body: string }
  | { type: "callout"; title: string; body: string; tone?: "blue" | "amber" }
  | {
    type: "code";
    language: string;
    code: string;
    caption?: string;
    /** For words rather than code: no scrolling sideways to read them. */
    wrap?: boolean;
  }
  | { type: "list"; items: string[] }
  | { type: "checklist"; items: string[] }
  | { type: "cards"; items: DocsLinkCard[] }
  | { type: "steps"; items: Array<{ title: string; body: string }> }
  | { type: "table"; columns: string[]; rows: string[][] }
  | { type: "endpoint"; method: "GET" | "POST"; path: string; body: string }
  | { type: "iconDownloads" }
  | { type: "atmosphereLoginConsole" };

export interface DocsLinkCard {
  title: string;
  body: string;
  href: string;
}

export interface DocsSection {
  id: string;
  title: string;
  intro?: string;
  blocks: DocsBlock[];
}

export interface DocsPage {
  slug: string;
  group: "Start" | "Guides" | "Hosts" | "Reference";
  navTitle: string;
  title: string;
  description: string;
  primaryCta?: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  sections: DocsSection[];
}

/** Which deployment the docs are about, so code copied from staging uses it. */
export interface DocsOrigins {
  site: string;
  login: string;
}

export function buildDocsPages(origins: DocsOrigins): DocsPage[] {
  return [
    ...loginDocsPages(origins),
    ...hostDocsPages(origins),
    ...referenceDocsPages(origins),
  ];
}

export const docsPages = buildDocsPages({
  site: siteOrigin(),
  login: loginOrigin(),
});

/** Pages that are now part of another one. */
export const MOVED_DOCS: Readonly<Record<string, string>> = {
  "get-started": "/docs/atmosphere-login",
  "oauth-handoff": "/docs/atmosphere-login",
  "production-checklist": "/docs/register-app",
  "app-records": "/docs",
  "sdk-reference": "/docs/reference",
};

export const defaultDocsSlug = "overview";

export function getDocsPage(slug: string): DocsPage | null {
  return docsPages.find((page) => page.slug === slug) ?? null;
}

export function docsHref(slug: string): string {
  return slug === defaultDocsSlug ? "/docs" : `/docs/${slug}`;
}

export function groupedDocsPages(): Array<
  { group: string; pages: DocsPage[] }
> {
  const groups = new Map<string, DocsPage[]>();
  for (const page of docsPages) {
    const pages = groups.get(page.group) ?? [];
    pages.push(page);
    groups.set(page.group, pages);
  }
  return [...groups.entries()].map(([group, pages]) => ({ group, pages }));
}
