// Opening a group like Technical Details makes the window longer. The clouds in
// its frame hang from the bottom edge, so lift them by the same amount and they
// stay put.
const view = document.querySelector(".sky-window");
const groups = [...view?.querySelectorAll("details.more") ?? []];

if (groups.length && "ResizeObserver" in globalThis) {
  const opened = (group) =>
    group.getBoundingClientRect().height -
    group.querySelector("summary").getBoundingClientRect().height -
    (group.offsetHeight - group.clientHeight);
  // This runs after layout and before paint, so the two never drift apart.
  const observer = new ResizeObserver(() => {
    const total = groups.reduce((sum, group) => sum + opened(group), 0);
    view.style.setProperty("--opened", `${Math.max(0, total)}px`);
  });
  for (const group of groups) observer.observe(group);
}
