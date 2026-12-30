import { render } from "preact";
import { useEffect } from "preact/hooks";
import { hostResults } from "../components/hosts/host-results.tsx";
import { useIslandT } from "../i18n/island.ts";
import {
  hostDetailHref,
  hostDirectoryHref,
  type HostDirectoryView,
  HOSTS_PER_PAGE,
  readHostDirectoryView,
} from "../lib/host-directory-navigation.ts";
import { type HostSearchText, searchHosts } from "../lib/host-search.ts";
import { isPlainLinkActivation } from "../lib/link-activation.ts";
import { makeRoomToType } from "../lib/room-to-type.ts";

/** Far more pages than there are, so it answers with every host. */
const EVERY_PAGE = 999;
const FRESH_MS = 60_000;
/** How long typing has to stop before what it found is worth reading out. */
const PAUSE_MS = 300;

interface ListedHost {
  row: HTMLElement;
  text: HostSearchText;
}

/**
 * Change the host list in place. Every link in it is also a page of its own, so
 * this fetches that page and moves the new part across, without moving you.
 * Typing doesn't wait for pages. It searches every host right here.
 */
export default function HostSearch() {
  const { hostsDirectory: copy } = useIslandT();
  useEffect(() => takeOver(copy), []);
  return null;
}

function takeOver(copy: ReturnType<typeof useIslandT>["hostsDirectory"]) {
  const results = document.getElementById("host-results")!;
  const status = document.getElementById("host-status")!;
  const form = document.getElementById("host-search")!;
  const box = document.getElementById("hosts-search-input") as HTMLInputElement;
  /** The list that's here, or on its way. */
  let wanted = address(location);
  let turn = 0;
  /** Whether the search in the address is still being typed. */
  let typing = false;
  let pause: ReturnType<typeof setTimeout> | undefined;

  /** Show the list a link leads to. */
  async function change(url: URL, link?: HTMLAnchorElement) {
    const mine = ++turn;
    wanted = address(url);
    const more = link?.rel === "next";
    const group = link?.closest("nav")?.getAttribute("aria-label");
    results.setAttribute("aria-busy", "true");
    const slow = setTimeout(() => {
      if (more) link.textContent = link.dataset.loading!;
    }, 150);
    try {
      const next = await listAt(wanted);
      if (mine !== turn) return;

      if (more) {
        // The longer list starts with what's already here. Only add the rest.
        const rows = results.querySelector(".host-list")!;
        const added = [...next.querySelectorAll(".host-row")]
          .slice(rows.children.length);
        rows.append(...added);
        results.querySelector(".host-more")!.replaceWith(
          ...next.querySelectorAll(".host-more"),
        );
        added[0]?.querySelector("a")?.focus({ preventScroll: true });
      } else {
        box.value = readHostDirectoryView(url.searchParams).query;
        results.replaceChildren(...next.childNodes);
        results.removeAttribute("data-typing");
        if (group) {
          results.querySelector<HTMLElement>(
            `nav[aria-label="${CSS.escape(group)}"] [aria-current]`,
          )?.focus({ preventScroll: true });
        }
      }
    } catch {
      // Go there the ordinary way instead.
      if (mine === turn) location.assign(url);
    } finally {
      clearTimeout(slow);
      if (mine === turn) results.removeAttribute("aria-busy");
    }
  }

  /** Show the list for what's in the box. */
  async function search() {
    const view = { ...shownView(), query: box.value.trim() };
    const href = hostDirectoryHref(view);
    if (href === wanted) return;
    const mine = ++turn;
    wanted = href;
    clearTimeout(pause);
    results.setAttribute("aria-busy", "true");
    try {
      const hosts = await everyHost(view);
      if (mine !== turn) return;
      draw(view, hosts);
      pause = setTimeout(settle, PAUSE_MS);
    } catch {
      if (mine !== turn) return;
      wanted = address(location);
      // Leave what they're typing alone. Enter or the next letter tries again.
      if (document.activeElement !== box) location.assign(href);
    } finally {
      if (mine === turn) results.removeAttribute("aria-busy");
    }
  }

  function shownView(): HostDirectoryView {
    return readHostDirectoryView(new URL(wanted, location.href).searchParams);
  }

  function draw(view: HostDirectoryView, hosts: ListedHost[]) {
    const { hosts: best, close } = searchHosts(
      hosts,
      view.query,
      ({ text }) => text,
    );
    const found = view.sort === "name"
      ? hosts.filter((host) => best.includes(host))
      : best;
    const returnTo = hostDirectoryHref(view);
    const drawn = document.createElement("div");
    render(hostResults({ view, copy, total: found.length, close }), drawn);
    drawn.querySelector(".host-list")?.append(
      ...found.slice(0, HOSTS_PER_PAGE).map(({ row, text }) => {
        // Its page leads back to this search.
        row.querySelectorAll<HTMLAnchorElement>('a[href^="/hosts/"]').forEach(
          (link) => {
            link.href = hostDetailHref(text.domains[0]!, returnTo) + link.hash;
          },
        );
        return row;
      }),
    );
    results.replaceChildren(...drawn.childNodes);
  }

  /** Put the search in the address, and read out what it came to. */
  function settle() {
    keep();
    status.textContent =
      results.querySelector(".list-title, .empty p")?.textContent ?? "";
  }

  function keep() {
    if (address(location) === wanted) return;
    // One step back undoes the whole search, not a letter of it.
    if (typing) history.replaceState(null, "", wanted);
    else history.pushState(null, "", wanted);
    typing = true;
  }

  const early = (event: Event) => {
    const link = listLink(event.target);
    // If this fails, the click asks again.
    if (link && !isSavingData()) {
      pageAt(address(destination(link))).catch(() => {});
    }
  };
  results.addEventListener("pointerdown", early);
  results.addEventListener("pointerover", (event) => {
    if (event.pointerType === "mouse") early(event);
  });

  results.addEventListener("click", (event) => {
    if (event.button || !isPlainLinkActivation(event)) return;
    // Wherever this leads, going back should find the search.
    keep();
    const link = listLink(event.target);
    if (!link) return;
    event.preventDefault();
    if (results.hasAttribute("aria-busy") && link.rel === "next") return;
    const url = destination(link);
    choose(link);
    clearTimeout(pause);
    typing = false;
    // More of the same list isn't somewhere new to go back from.
    if (link.rel === "next") history.replaceState(null, "", url);
    else history.pushState(null, "", url);
    change(url, link);
  });

  box.addEventListener("focus", () => {
    // Have them ready by the first letter. If this fails, that asks again.
    if (!isSavingData()) everyHost(shownView()).catch(() => {});
  });
  box.addEventListener("input", search);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    search();
    keep();
    // That search is done, so the next one is a step of its own.
    typing = false;
    // Put a phone's keyboard away, so the results are in view.
    (document.activeElement as HTMLElement | null)?.blur();
  });

  addEventListener("popstate", () => {
    clearTimeout(pause);
    typing = false;
    const url = new URL(location.href);
    if (address(url) !== wanted) change(url);
  });

  makeRoomToType(box, results, ".host-list, .empty");
}

function address(url: URL | Location): string {
  return url.pathname + url.search;
}

function listLink(target: EventTarget | null): HTMLAnchorElement | null {
  const link = (target as Element).closest("a");
  return link?.pathname === "/hosts" && link.origin === location.origin
    ? link
    : null;
}

/** Where a link leads, without the spot to scroll to when scripts are off. */
function destination(link: HTMLAnchorElement): URL {
  const url = new URL(link.href);
  url.hash = "";
  return url;
}

/** Move the thumb now. The list it stands for follows. */
function choose(link: HTMLAnchorElement) {
  const nav = link.closest("nav");
  if (!nav) return;
  nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
  link.setAttribute("aria-current", "true");
}

function isSavingData(): boolean {
  return (navigator as { connection?: { saveData?: boolean } }).connection
    ?.saveData === true;
}

// Pages we've fetched lately. Going back to one doesn't wait, and neither does
// one we asked for as soon as a finger or a pointer reached its link.
const pages = new Map<string, { html: Promise<string>; at: number }>();

function pageAt(href: string): Promise<string> {
  const kept = pages.get(href);
  if (kept && performance.now() - kept.at < FRESH_MS) return kept.html;
  const html = fetch(href, { headers: { accept: "text/html" } })
    .then((response) => {
      if (!response.ok) throw new Error(`Hosts returned ${response.status}`);
      return response.text();
    });
  html.catch(() => {
    if (pages.get(href)?.html === html) pages.delete(href);
  });
  pages.delete(href);
  pages.set(href, { html, at: performance.now() });
  if (pages.size > 12) pages.delete(pages.keys().next().value!);
  return html;
}

async function listAt(href: string): Promise<HTMLElement> {
  const page = new DOMParser().parseFromString(await pageAt(href), "text/html");
  const list = page.getElementById("host-results");
  if (!list) throw new Error("No host list on that page");
  return list;
}

const searchable = new Map<string, Promise<ListedHost[]>>();

/** Every host with this filter and in this order. We ask for them once. */
function everyHost(view: HostDirectoryView): Promise<ListedHost[]> {
  const href = hostDirectoryHref({ ...view, query: "" }, EVERY_PAGE);
  let hosts = searchable.get(href);
  if (!hosts) {
    hosts = listAt(href).then((list) => {
      const rows = [...list.querySelectorAll<HTMLElement>("[data-search]")];
      if (!rows.length) throw new Error("No hosts to search");
      list.querySelector("#more")?.remove();
      return rows.map((row) => ({
        row,
        text: JSON.parse(row.dataset.search!),
      }));
    });
    searchable.set(href, hosts);
    hosts.catch(() => searchable.delete(href));
  }
  return hosts;
}
