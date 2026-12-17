// Change the host list in place. Every link here is also a page of its own, so
// this fetches that page and moves the new part across, without moving you.
const results = document.getElementById("host-results");
const form = document.getElementById("host-search");
const address = (url) => url.pathname + url.search;
let shown = address(globalThis.location);
let turn = 0;

async function change(url, link) {
  const mine = ++turn;
  const more = link?.rel === "next";
  const group = link?.closest("nav")?.getAttribute("aria-label");
  results.setAttribute("aria-busy", "true");
  const slow = setTimeout(() => {
    if (more) link.firstChild.textContent = link.dataset.loading;
  }, 150);
  try {
    const response = await fetch(url, { headers: { accept: "text/html" } });
    if (!response.ok) throw new Error(`Hosts returned ${response.status}`);
    const page = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    const next = page.getElementById("host-results");
    if (!next) throw new Error("No host list on that page");
    if (mine !== turn) return;

    if (more) {
      // The longer list starts with what's already here. Only add the rest.
      const list = results.querySelector(".host-list");
      const added = [...next.querySelectorAll(".host-row")]
        .slice(list.children.length);
      list.append(...added);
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
  results.addEventListener("click", (event) => {
    if (
      event.button || event.metaKey || event.ctrlKey || event.shiftKey ||
      event.altKey
    ) return;
    const link = event.target.closest("a");
    if (
      !link || link.pathname !== "/hosts" || link.origin !== location.origin
    ) {
      return;
    }
    event.preventDefault();
    if (results.hasAttribute("aria-busy") && link.rel === "next") return;
    const url = new URL(link.href);
    url.hash = "";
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
