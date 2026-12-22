// Opening Technical Details makes the window longer. The clouds in its frame
// hang from the bottom edge, so lift them by the same amount and they stay put.
const more = document.querySelector(".host-window .more");
const summary = more?.querySelector("summary");

if (summary && "ResizeObserver" in globalThis) {
  const view = more.closest(".host-window");
  // This runs after layout and before paint, so the two never drift apart.
  new ResizeObserver(() => {
    const opened = more.getBoundingClientRect().height -
      summary.getBoundingClientRect().height -
      (more.offsetHeight - more.clientHeight);
    view.style.setProperty("--opened", `${Math.max(0, opened)}px`);
  }).observe(more);
}
