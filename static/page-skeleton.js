// A page that takes a moment gets the small dark spinner an iPhone would show.
// The page you're on stays put underneath until the next one is ready.
const loadingId = "page-loading";
const loadingDelayMs = 400;
let showTimer = 0;

function isPage(url) {
  return url.origin === globalThis.location.origin &&
    !url.pathname.startsWith("/api/");
}

function showLoading() {
  let loading = document.getElementById(loadingId);
  if (!loading) {
    loading = document.createElement("div");
    loading.id = loadingId;
    loading.className = "page-loading";
    loading.setAttribute("role", "status");
    loading.innerHTML = "<i></i><span>Loading…</span>";
    document.body.append(loading);
  }
  loading.hidden = false;
}

function scheduleLoading() {
  clearTimeout(showTimer);
  showTimer = globalThis.setTimeout(showLoading, loadingDelayMs);
}

function hideLoading() {
  clearTimeout(showTimer);
  const loading = document.getElementById(loadingId);
  if (loading) loading.hidden = true;
}

if (typeof document !== "undefined") {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest("a[href]");
    if (!(link instanceof HTMLAnchorElement)) return;
    if (link.target && link.target !== "_self") return;
    if (link.hasAttribute("download") || link.hasAttribute("data-opening")) {
      return;
    }

    const url = new URL(link.href, globalThis.location.href);
    if (url.hash && url.pathname === globalThis.location.pathname) return;
    if (!isPage(url)) return;

    scheduleLoading();
  });

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;

    globalThis.setTimeout(() => {
      if (event.defaultPrevented) return;
      const rawAction = form.getAttribute("action")?.trim();
      if (!rawAction) return;
      let url;
      try {
        url = new URL(rawAction, `${globalThis.location.origin}/`);
      } catch {
        return;
      }
      if (!isPage(url)) return;
      scheduleLoading();
    }, 0);
  });

  globalThis.addEventListener("pageshow", hideLoading);
  document.addEventListener("atmo:hide-page-skeleton", hideLoading);
}
