function copyCode(button) {
  const figure = button.closest("[data-docs-code]");
  const code = figure?.querySelector("code");
  const text = code?.textContent ?? "";
  if (!text.trim()) return;

  copyText(text).then(() => {
    setCopyState(button, "Copied", true);
  }).catch(() => {
    selectCode(code);
    setCopyState(button, "Selected", false);
  });
}

/** Puts the page's Markdown on the clipboard. Safari only allows that straight
 * after the press, so it's handed a promise rather than waiting for the text. */
async function copyPage(button) {
  const address = button.dataset.docsCopyPage;
  const loading = fetch(address).then((response) => {
    if (!response.ok) throw new Error(`the page answered ${response.status}`);
    return response.text();
  });
  try {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": loading.then((text) =>
            new Blob([text], { type: "text/plain" })
          ),
        }),
      ]);
    } catch {
      await copyText(await loading);
    }
    setCopyState(button, "Copied", true);
  } catch {
    // They can still copy it by hand.
    location.assign(address);
  }
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall through to the textarea fallback for local/dev browser contexts.
    }
  }
  fallbackCopyText(text);
}

function fallbackCopyText(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  document.body.append(textarea);
  textarea.select();
  try {
    if (!document.execCommand("copy")) throw new Error("copy command failed");
  } finally {
    textarea.remove();
  }
}

function selectCode(code) {
  const selection = getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(code);
  selection.removeAllRanges();
  selection.addRange(range);
}

const copyTimers = new WeakMap();
const copyLabels = new WeakMap();

function setCopyState(button, label, copied) {
  if (!copyLabels.has(button)) copyLabels.set(button, button.textContent);
  const status = button.parentElement.querySelector("[data-docs-copy-status]");
  clearTimeout(copyTimers.get(button));
  button.textContent = label;
  if (status) status.textContent = label;
  if (copied) button.setAttribute("data-copied", "true");
  else button.removeAttribute("data-copied");
  copyTimers.set(
    button,
    setTimeout(() => {
      button.textContent = copyLabels.get(button);
      if (status) status.textContent = "";
      button.removeAttribute("data-copied");
      copyTimers.delete(button);
    }, 1400),
  );
}

function initTocScrollSpy() {
  const toc = document.querySelector(".docs-toc");
  if (!toc) return;
  const links = Array.from(toc.querySelectorAll('a[href^="#"]'));
  const sections = links.map((link) => {
    const id = decodeURIComponent(link.hash.slice(1));
    const section = document.getElementById(id);
    return section ? { id, link, section } : null;
  }).filter(Boolean);
  if (sections.length === 0) return;

  function activate(id) {
    for (const item of sections) {
      const isActive = item.id === id;
      item.link.classList.toggle("is-active", isActive);
      if (isActive) {
        item.link.setAttribute("aria-current", "location");
      } else {
        item.link.removeAttribute("aria-current");
      }
    }
  }

  function activeSectionId() {
    const threshold = Math.min(globalThis.innerHeight * 0.36, 220);
    let active = sections[0].id;
    for (const item of sections) {
      if (item.section.getBoundingClientRect().top <= threshold) {
        active = item.id;
      } else {
        break;
      }
    }
    const pageBottom = globalThis.scrollY + globalThis.innerHeight;
    const documentBottom = document.documentElement.scrollHeight;
    if (pageBottom >= documentBottom - 4) {
      active = sections[sections.length - 1].id;
    }
    return active;
  }

  function updateActiveSection() {
    activate(activeSectionId());
  }

  let pending = false;
  function scheduleUpdate() {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      updateActiveSection();
    }, 16);
  }

  globalThis.addEventListener("scroll", scheduleUpdate, { passive: true });
  globalThis.addEventListener("resize", scheduleUpdate);
  globalThis.addEventListener("hashchange", scheduleUpdate);
  updateActiveSection();
}

function initTocDisclosure() {
  const toc = document.querySelector("details.docs-toc");
  if (!toc) return;
  const compact = globalThis.matchMedia("(max-width: 1120px)");
  function updateLayout() {
    toc.open = !compact.matches;
  }
  compact.addEventListener("change", updateLayout);
  updateLayout();
}

function initDocsNavPosition() {
  const nav = document.querySelector(".docs-nav");
  const active = nav?.querySelector('a[aria-current="page"]');
  if (!nav || !active) return;

  const controls = document.querySelector(".docs-rail-controls");
  const buttons = controls?.querySelectorAll("[data-docs-scroll]") ?? [];
  const motion = globalThis.matchMedia("(prefers-reduced-motion: reduce)");

  function updateControls() {
    if (!controls) return;
    const end = nav.scrollWidth - nav.clientWidth;
    controls.hidden = end <= 1;
    for (const button of buttons) {
      button.disabled = Number(button.dataset.docsScroll) < 0
        ? nav.scrollLeft <= 1
        : nav.scrollLeft >= end - 1;
    }
  }

  for (const button of buttons) {
    button.addEventListener("click", () => {
      nav.scrollBy({
        left: Number(button.dataset.docsScroll) * nav.clientWidth * 0.8,
        behavior: motion.matches ? "instant" : "smooth",
      });
    });
  }
  nav.addEventListener("scroll", updateControls, { passive: true });

  function scrollActiveIntoView() {
    updateControls();
    const sidebar = nav.closest(".docs-sidebar");
    if (sidebar && sidebar.scrollHeight > sidebar.clientHeight) {
      const box = sidebar.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      if (item.top < box.top) sidebar.scrollTop += item.top - box.top;
      else if (item.bottom > box.bottom) {
        sidebar.scrollTop += Math.ceil(item.bottom - box.bottom) + 4;
      }
    }
    if (nav.scrollWidth <= nav.clientWidth) return;
    const navBox = nav.getBoundingClientRect();
    const activeBox = active.getBoundingClientRect();
    nav.scrollTo({
      left: nav.scrollLeft + activeBox.left - navBox.left -
        (nav.clientWidth - activeBox.width) / 2,
      behavior: "auto",
    });
  }

  requestAnimationFrame(scrollActiveIntoView);
  document.fonts?.ready.then(scrollActiveIntoView);
  globalThis.addEventListener("resize", () => {
    requestAnimationFrame(scrollActiveIntoView);
  });
}

document.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const button = target.closest("[data-docs-copy], [data-docs-copy-page]");
  if (!(button instanceof HTMLButtonElement)) return;
  if (button.dataset.docsCopyPage) copyPage(button);
  else copyCode(button);
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    initTocScrollSpy();
    initTocDisclosure();
    initDocsNavPosition();
  });
} else {
  initTocScrollSpy();
  initTocDisclosure();
  initDocsNavPosition();
}
