import { isPlainLinkActivation } from "./link-activation.ts";

/**
 * A phone's keyboard covers half the page, so what a search finds should sit
 * right under its box. While someone types, this marks `results` for the styles
 * to put its filters away, and brings the box up to the top.
 */
export function makeRoomToType(
  box: HTMLInputElement,
  results: HTMLElement,
  /** Finds the list among the results. */
  list: string,
): void {
  const showFilters = () => results.removeAttribute("data-typing");

  box.addEventListener("input", () => {
    results.toggleAttribute("data-typing", box.value.trim() !== "");
    requestAnimationFrame(() => {
      const { height, offsetTop } = visualViewport ??
        { height: innerHeight, offsetTop: 0 };
      const top = results.querySelector(list)?.getBoundingClientRect().top ?? 0;
      if (top - offsetTop <= height - 100) return;
      box.closest(".search")?.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    });
  });

  // Coming back, the filters push the list down, so let a tap land first. If it
  // opened another page, there's no need for them.
  let leaving = false;
  const check = () =>
    setTimeout(() => {
      if (leaving) return;
      if (document.activeElement !== box || !box.value.trim()) showFilters();
    });
  results.addEventListener("click", (event) => {
    leaving = !event.defaultPrevented && isPlainLinkActivation(event) &&
      !!(event.target as Element).closest("a[href]");
    check();
  });
  box.addEventListener("blur", check);
  // They're there again for whoever comes back.
  addEventListener("pagehide", () => {
    leaving = false;
    showFilters();
  });
  // Android can put its keyboard away without leaving the box.
  visualViewport?.addEventListener("resize", () => {
    const { clientHeight } = document.documentElement;
    if (visualViewport!.height > clientHeight - 100) showFilters();
  });
}
