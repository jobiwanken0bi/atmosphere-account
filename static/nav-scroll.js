function syncCurrentPage() {
  const nav = document.getElementById("main-nav");
  if (!nav) return;

  const path = globalThis.location.pathname;
  nav.querySelectorAll(".nav-links .nav-btn").forEach((link) => {
    const href = link.getAttribute("href");
    const active = href === "/hosts"
      ? path === "/hosts" || path.startsWith("/hosts/")
      : href === "/docs"
      ? path === "/docs" || path.startsWith("/docs/")
      : href === path;

    if (active) {
      link.setAttribute("aria-current", "page");
      link.dataset.current = "true";
    } else {
      link.removeAttribute("aria-current");
      delete link.dataset.current;
    }
  });
}

function syncScrollState() {
  const nav = document.getElementById("main-nav");
  if (!nav) return;
  if (nav.dataset.scrollEffects === "false") {
    nav.classList.remove("scrolled");
    return;
  }
  nav.classList.toggle("scrolled", globalThis.scrollY > 40);
}

let scrollFrame = 0;
function scheduleScrollSync() {
  if (scrollFrame) return;
  scrollFrame = globalThis.requestAnimationFrame(() => {
    scrollFrame = 0;
    syncScrollState();
  });
}

syncCurrentPage();
syncScrollState();
if (document.getElementById("main-nav")?.dataset.scrollEffects !== "false") {
  globalThis.addEventListener("scroll", scheduleScrollSync, { passive: true });
}
globalThis.addEventListener("pageshow", () => {
  syncCurrentPage();
  syncScrollState();
});

// Track the pointer only over the hero. Limit movement to a few pixels,
// coalesce events and let CSS handle easing, with no idle animation loop.
const sky = document.querySelector(".landing .cloud-layer");
const moments = document.querySelector(".hero .moments");
const hero = document.querySelector(".hero");
if (sky && moments && hero) {
  const layers = [sky, moments];
  const motion = globalThis.matchMedia(
    "(prefers-reduced-motion: no-preference) and (pointer: fine)",
  );
  let frame = 0;
  const clear = () => {
    globalThis.cancelAnimationFrame(frame);
    for (const layer of layers) {
      layer.style.removeProperty("--x");
      layer.style.removeProperty("--y");
    }
  };
  hero.addEventListener("pointermove", (event) => {
    if (!motion.matches || event.pointerType === "touch") return;
    globalThis.cancelAnimationFrame(frame);
    frame = globalThis.requestAnimationFrame(() => {
      const x = event.clientX / globalThis.innerWidth - 0.5;
      const y = event.clientY / globalThis.innerHeight - 0.5;
      for (const layer of layers) {
        layer.style.setProperty("--x", String(Math.round(x * 28)) + "px");
        layer.style.setProperty("--y", String(Math.round(y * 24)) + "px");
      }
    });
  }, { passive: true });
  hero.addEventListener("pointerleave", clear);
  motion.addEventListener("change", clear);
}

// One short flourish when each homepage sticker becomes visible. A visitor
// can replay it by passing the pointer over it. No timers or idle loops.
if (
  moments && "IntersectionObserver" in globalThis &&
  globalThis.matchMedia("(prefers-reduced-motion: no-preference)").matches
) {
  const enter = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (entry.intersectionRatio < 0.6) continue;
      observer.unobserve(entry.target);
      entry.target.classList.add("is-playing");
    }
  }, { threshold: 0.6 });
  for (const sticker of document.querySelectorAll("[data-sticker]")) {
    enter.observe(sticker);
    sticker.addEventListener(
      "pointerenter",
      () => sticker.classList.add("is-playing"),
    );
    sticker.addEventListener("animationend", (event) => {
      if (!event.pseudoElement && event.target === sticker) {
        sticker.classList.remove("is-playing");
      }
    });
  }
}
