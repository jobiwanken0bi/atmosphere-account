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

const motionAllowed = globalThis.matchMedia(
  "(prefers-reduced-motion: no-preference)",
);
const homeLogo = document.querySelector('.nav-logo[href="#page-top"]');
const footerLogo = document.querySelector(".footer-logo");
let winkTimer;

// Give the homepage one little hello, then leave some space between winks.
// A visitor-triggered wink starts the wait over, even on the footer.
function scheduleWink(delay = 11_000 + Math.random() * 5_000) {
  globalThis.clearTimeout(winkTimer);
  if (!homeLogo || !motionAllowed.matches || document.hidden) return;
  winkTimer = globalThis.setTimeout(() => {
    const footer = footerLogo?.getBoundingClientRect();
    const inView = footer && footer.top >= 0 &&
      footer.bottom <= globalThis.innerHeight;
    wink(inView ? footerLogo : homeLogo);
  }, delay);
}

function wink(brand) {
  if (!motionAllowed.matches || document.hidden) return;
  brand.classList.add("is-winking");
  scheduleWink();
}

if (homeLogo) {
  scheduleWink(3_000);
  document.addEventListener("visibilitychange", () => scheduleWink());
  motionAllowed.addEventListener("change", () => scheduleWink());
}

for (const brand of document.querySelectorAll(".nav-logo, .footer-logo")) {
  brand.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "touch") wink(brand);
  });
  brand.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") wink(brand);
  });
  brand.addEventListener("focus", () => {
    if (brand.matches(":focus-visible")) wink(brand);
  });
  const reset = (event) => {
    if (event.animationName === "cloud-tilt") {
      brand.classList.remove("is-winking");
    }
  };
  brand.addEventListener("animationend", reset);
  brand.addEventListener("animationcancel", reset);
}

// Track the pointer only over the hero. Limit movement to a few pixels,
// coalesce events and let CSS handle easing, with no idle animation loop.
const moments = document.querySelector(".hero .moments");
const hero = document.querySelector(".hero");
if (moments && hero) {
  const motion = globalThis.matchMedia(
    "(prefers-reduced-motion: no-preference) and (pointer: fine)",
  );
  let frame = 0;
  const clear = () => {
    globalThis.cancelAnimationFrame(frame);
    moments.style.removeProperty("--x");
    moments.style.removeProperty("--y");
  };
  hero.addEventListener("pointermove", (event) => {
    if (!motion.matches || event.pointerType === "touch") return;
    globalThis.cancelAnimationFrame(frame);
    frame = globalThis.requestAnimationFrame(() => {
      const x = event.clientX / globalThis.innerWidth - 0.5;
      const y = event.clientY / globalThis.innerHeight - 0.5;
      moments.style.setProperty("--x", String(Math.round(x * 28)) + "px");
      moments.style.setProperty("--y", String(Math.round(y * 24)) + "px");
    });
  }, { passive: true });
  hero.addEventListener("pointerleave", clear);
  motion.addEventListener("change", clear);
}

// The phone, globe and cat can leave the screen at different times.
if (moments && "IntersectionObserver" in globalThis) {
  const visibility = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      entry.target.classList.toggle("is-offscreen", !entry.isIntersecting);
    }
  });
  for (const loop of moments.querySelectorAll("[data-loop]")) {
    visibility.observe(loop);
  }
}

// Load and play the old-web trinkets only near the viewport.
if ("IntersectionObserver" in globalThis) {
  const nearby = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      target.classList.toggle("is-near", isIntersecting);
    }
  }, { rootMargin: "200px" });
  for (const trinket of document.querySelectorAll(".trinket")) {
    nearby.observe(trinket);
  }
}

// During the rest between flips, a mouse hover can start the next one early.
const phone = moments?.querySelector(".phone-art");
phone?.addEventListener("pointerenter", (event) => {
  if (event.pointerType !== "mouse") return;
  const layers = phone.getAnimations({ subtree: true });
  const ring = layers.find((layer) => layer.animationName === "phone-ring");
  if (
    ring?.playState === "running" &&
    ring.effect.getComputedTiming().progress >= 0.25
  ) {
    for (const layer of layers) layer.currentTime = 0;
  }
});

// Below the hero, give each visible illustration a turn before replaying
// any of them. A single timer sleeps until the next one is due.
function observeStickers() {
  const visible = new Set();
  const playing = new Set();
  const due = new WeakMap();
  let lastEnd = -Infinity;
  let timer;

  function schedule() {
    globalThis.clearTimeout(timer);
    if (document.hidden || !motionAllowed.matches || playing.size) return;

    let next;
    let earliest = Infinity;
    for (const sticker of visible) {
      const time = due.get(sticker) ?? 0;
      if (time < earliest) {
        earliest = time;
        next = sticker;
      }
    }
    if (!next) return;

    // A short beat between introductions, more breathing room on repeats.
    const gap = earliest === 0 ? 350 : 2_000;
    const delay = Math.max(earliest, lastEnd + gap) - performance.now();
    timer = globalThis.setTimeout(() => play(next), Math.max(150, delay));
  }

  function play(sticker) {
    if (
      document.hidden || !motionAllowed.matches ||
      sticker.classList.contains("is-playing")
    ) return;
    sticker.classList.add("is-playing");
    if (moments.contains(sticker)) return;

    globalThis.clearTimeout(timer);
    playing.add(sticker);
    due.set(
      sticker,
      sticker.dataset.sticker === "repeat"
        ? performance.now() + 16_000
        : Infinity,
    );
  }

  function stop(sticker) {
    sticker.classList.remove("is-playing");
    if (playing.delete(sticker)) {
      lastEnd = performance.now();
      schedule();
    }
  }

  const enter = new IntersectionObserver((entries, observer) => {
    for (const { target, intersectionRatio, isIntersecting } of entries) {
      if (moments.contains(target)) {
        if (intersectionRatio >= 0.6) {
          observer.unobserve(target);
          play(target);
        }
      } else if (intersectionRatio >= 0.6) {
        visible.add(target);
      } else {
        visible.delete(target);
        if (!isIntersecting && playing.has(target)) stop(target);
      }
    }
    schedule();
  }, { threshold: [0, 0.6] });

  for (const sticker of document.querySelectorAll("[data-sticker]")) {
    enter.observe(sticker);
    const target = sticker.closest(".choice-card") ?? sticker;
    target.addEventListener("pointerenter", () => play(sticker));
    const finish = (event) => {
      if (!event.pseudoElement && event.target === sticker) stop(sticker);
    };
    sticker.addEventListener("animationend", finish);
    sticker.addEventListener("animationcancel", finish);
  }

  const refresh = () => {
    if (document.hidden || !motionAllowed.matches) {
      for (const sticker of playing) stop(sticker);
    }
    schedule();
  };
  document.addEventListener("visibilitychange", refresh);
  motionAllowed.addEventListener("change", refresh);
}

if (moments && "IntersectionObserver" in globalThis) observeStickers();
