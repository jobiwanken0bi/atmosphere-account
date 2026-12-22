// Change the host list in place. Every link here is also a page of its own, so
// this fetches that page and moves the new part across, without moving you.
const results = document.getElementById("host-results");
const form = document.getElementById("host-search");
const address = (url) => url.pathname + url.search;
let shown = address(globalThis.location);
let turn = 0;

// Lists we've fetched lately. Going back to one doesn't wait, and neither does
// a list we asked for as soon as a finger or a pointer reached its link.
const lists = new Map();
const freshFor = 60_000;

function list(url) {
  const key = address(url);
  const kept = lists.get(key);
  if (kept && performance.now() - kept.at < freshFor) return kept.html;
  const html = fetch(url, { headers: { accept: "text/html" } })
    .then((response) => {
      if (!response.ok) throw new Error(`Hosts returned ${response.status}`);
      return response.text();
    });
  html.catch(() => {
    if (lists.get(key)?.html === html) lists.delete(key);
  });
  lists.delete(key);
  lists.set(key, { html, at: performance.now() });
  if (lists.size > 12) lists.delete(lists.keys().next().value);
  return html;
}

function listLink(target) {
  const link = target.closest?.("a");
  return link?.pathname === "/hosts" && link.origin === location.origin
    ? link
    : null;
}

/** Where a link leads, without the spot to scroll to when scripts are off. */
function destination(link) {
  const url = new URL(link.href);
  url.hash = "";
  return url;
}

/** Move the thumb now. The list it stands for follows. */
function choose(link) {
  const nav = link.closest("nav");
  if (!nav) return;
  nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
  link.setAttribute("aria-current", "true");
}

async function change(url, link) {
  const mine = ++turn;
  const more = link?.rel === "next";
  const group = link?.closest("nav")?.getAttribute("aria-label");
  results.setAttribute("aria-busy", "true");
  const slow = setTimeout(() => {
    if (more) link.firstChild.textContent = link.dataset.loading;
  }, 150);
  try {
    const page = new DOMParser().parseFromString(await list(url), "text/html");
    const next = page.getElementById("host-results");
    if (!next) throw new Error("No host list on that page");
    if (mine !== turn) return;

    if (more) {
      // The longer list starts with what's already here. Only add the rest.
      const rows = results.querySelector(".host-list");
      const added = [...next.querySelectorAll(".host-row")]
        .slice(rows.children.length);
      rows.append(...added);
      results.querySelector(".host-more").replaceWith(
        ...next.querySelectorAll(".host-more"),
      );
      added[0]?.querySelector("a").focus({ preventScroll: true });
    } else {
      results.replaceChildren(...next.childNodes);
      form.elements.q.value = page.getElementById("hosts-search-input").value;
      if (group) {
        results.querySelector(
          `nav[aria-label="${CSS.escape(group)}"] [aria-current]`,
        )?.focus({ preventScroll: true });
      }
    }
    shown = address(url);
  } catch {
    // Go there the ordinary way instead.
    globalThis.location.assign(url);
  } finally {
    clearTimeout(slow);
    if (mine === turn) results.removeAttribute("aria-busy");
  }
}

if (results && form) {
  const early = (event) => {
    const link = listLink(event.target);
    if (!link || navigator.connection?.saveData) return;
    // If this fails, the click asks again.
    list(destination(link)).catch(() => {});
  };
  results.addEventListener("pointerdown", early);
  results.addEventListener("pointerover", (event) => {
    if (event.pointerType === "mouse") early(event);
  });

  results.addEventListener("click", (event) => {
    if (
      event.button || event.metaKey || event.ctrlKey || event.shiftKey ||
      event.altKey
    ) return;
    const link = listLink(event.target);
    if (!link) return;
    event.preventDefault();
    if (results.hasAttribute("aria-busy") && link.rel === "next") return;
    const url = destination(link);
    choose(link);
    // More of the same list isn't somewhere new to go back from.
    if (link.rel === "next") history.replaceState(null, "", url);
    else history.pushState(null, "", url);
    change(url, link);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const params = new URLSearchParams(new FormData(form));
    if (!params.get("q").trim()) params.delete("q");
    const url = new URL("/hosts", location.href);
    url.search = params;
    history.pushState(null, "", url);
    // Put a phone's keyboard away, so the results are in view.
    document.activeElement?.blur();
    change(url);
  });

  globalThis.addEventListener("popstate", () => {
    const url = new URL(location.href);
    if (address(url) !== shown) change(url);
  });
}
