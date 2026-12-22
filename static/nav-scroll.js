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

syncCurrentPage();
globalThis.addEventListener("pageshow", syncCurrentPage);

// A marker at the top of the page reports when it scrolls away. Reading the
// scroll position on every frame would make the browser restyle each time.
if (
  document.getElementById("main-nav")?.dataset.scrollEffects !== "false" &&
  "IntersectionObserver" in globalThis
) {
  const marker = document.createElement("i");
  marker.ariaHidden = "true";
  marker.style.cssText =
    "position:absolute;top:0;width:1px;height:40px;pointer-events:none";
  document.body.prepend(marker);
  new IntersectionObserver(([entry]) => {
    document.getElementById("main-nav")
      ?.classList.toggle("scrolled", !entry.isIntersecting);
  }).observe(marker);
}

// Coming back to a page puts you where you were on it. The bar has to know that
// before anything is drawn, so leave it a note. The script in Nav.tsx reads it.
globalThis.addEventListener("pagehide", () => {
  try {
    sessionStorage.setItem(
      `scroll:${location.pathname}${location.search}`,
      String(Math.round(globalThis.scrollY)),
    );
  } catch {
    // Storage can be turned off. The bar just catches up a moment later.
  }
});

// If the back link leads to the list you came from, really go back. That
// keeps your place, where following the link would start again from the top.
document.addEventListener("click", (event) => {
  const link = event.target.closest?.(".screen-bar > .back, .window-back");
  if (
    !["/hosts", "/signin"].includes(link?.pathname) ||
    event.button || event.metaKey ||
    event.ctrlKey || event.shiftKey || event.altKey
  ) return;
  const entries = globalThis.navigation?.entries?.();
  const entry = entries?.[globalThis.navigation.currentEntry.index - 1];
  // The sign-in pages keep their address to themselves, which is how we know
  // that's where you were.
  if (entry?.url !== null || link.pathname !== "/signin") {
    const before = entries ? entry?.url : !location.hash && document.referrer;
    if (!before) return;
    const { origin, pathname } = new URL(before);
    if (origin !== location.origin || pathname !== link.pathname) return;
  }
  event.preventDefault();
  history.back();
});

const motionAllowed = globalThis.matchMedia(
  "(prefers-reduced-motion: no-preference)",
);

// One switch holds every GIF still. The class sits on the root, so CSS can
// pause them without watching the whole page for the checkbox.
const still = document.querySelector(".still-switch input");
if (still) {
  const hold = () =>
    document.documentElement.classList.toggle("is-still", still.checked);
  still.addEventListener("change", hold);
  globalThis.addEventListener("pageshow", hold);
  hold();
}

// Sections fetch their art when they're close.
const sections = document.querySelectorAll(".landing > *, .home-footer");
if (sections.length && "IntersectionObserver" in globalThis) {
  const close = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.add("is-close");
      close.unobserve(target);
    }
  }, { rootMargin: "700px" });
  for (const section of sections) close.observe(section);

  // Anything that loops rests whenever it's out of sight. Whatever walks is
  // watched through the path it walks on, which doesn't move.
  const away = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      target.classList.toggle("is-away", !isIntersecting);
    }
  });
  for (
    const loop of document.querySelectorAll(
      ".trinket:not(.walkers *, .road *), .edge-walk, .road, .parade, " +
        ".typing, .tiny-bubbles, .space-scene, .heart-word, .film-preview",
    )
  ) away.observe(loop);
}

// The first screen is drawn on its own, and home.css has the browser skip the
// rest. Lay those sections out one by one while nothing else is going on, so
// the page is whole again before anyone gets there.
const waiting = [...sections];
const whenIdle = globalThis.requestIdleCallback
  ? (work) => globalThis.requestIdleCallback(work, { timeout: 400 })
  : (work) => globalThis.setTimeout(work, 50);
function layOutNext() {
  const section = waiting.shift();
  if (!section) return;
  section.classList.add("is-laid-out");
  whenIdle(layOutNext);
}
if (waiting.length) whenIdle(layOutNext);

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

// Each draggable hero animation can leave the screen at a different time.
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

// Every crop of the photo comes from the same sheet, which is 2.03 times as
// tall as the crop is wide. Line the sheets up and the crops match exactly.
function sheetTop(element, box) {
  const style = getComputedStyle(element);
  if (style.backgroundImage === "none") return 0;
  const position = parseFloat(style.backgroundPositionY) / 100;
  return (2.03 - box.height / box.width) * position;
}

// Both copies take the same path, so the fade between them can't be seen.
// Start from wherever the last one is now, even partway through a move.
// Return the move, so every part is measured before any of them starts.
function carry(before, after) {
  const pair = [before, after];
  const start = before.getBoundingClientRect();
  for (const element of pair) {
    for (const move of element.getAnimations()) {
      if (move.id === "carry") move.cancel();
    }
  }
  const boxes = pair.map((element) => element.getBoundingClientRect());
  const sheets = pair.map((element, i) => sheetTop(element, boxes[i]));
  const corners = pair.map((element) => getComputedStyle(element).borderRadius);
  const ends = [start, boxes[1]];
  return () =>
    pair.forEach((element, i) => {
      const box = boxes[i];
      const frames = ends.map((end, j) => {
        const scale = end.width / box.width;
        const y = end.y + (sheets[i] - sheets[j]) * end.width;
        const above = Math.max(0, (end.y - y) / scale);
        const below = Math.max(0, box.height - (end.bottom - y) / scale);
        return {
          transform: `translate(${end.x - box.x}px, ${
            y - box.y
          }px) scale(${scale})`,
          clipPath: `inset(${above}px 0 ${below}px round ${corners[j]})`,
        };
      });
      element.animate(frames, {
        id: "carry",
        duration: 460,
        easing: "cubic-bezier(0.3, 0.72, 0.12, 1)",
      });
    });
}

// The same photo appears in three apps. Carry the photo and
// its author to their new places so it reads as the same post. CSS decides
// which card is shown, and the choices work without this.
const photos = document.querySelector(".post-preview");
if (photos) {
  const cards = [...photos.querySelectorAll(".post-screen > div")];
  const current = () =>
    cards.find((card) =>
      getComputedStyle(card).getPropertyValue("--shown").trim() === "1"
    );
  let shown = current();
  photos.addEventListener("change", () => {
    const last = shown;
    shown = current();
    if (!motionAllowed.matches || !last || !shown || last === shown) return;
    const moves = [".shot-surf", ".post-author"].map((part) => {
      const before = last.querySelector(part);
      const after = shown.querySelector(part);
      return before && after ? carry(before, after) : null;
    });
    for (const move of moves) move?.();
  });
}

// A link to a question scrolls there by itself. Open it too.
function openLinkedAnswer() {
  const item = document.getElementById(globalThis.location.hash.slice(1));
  if (item?.matches(".faq-item")) item.open = true;
}
globalThis.addEventListener("hashchange", openLinkedAnswer);
openLinkedAnswer();

// Size each stop from the rendered type, including font loads and breakpoints.
// The reel and its labels keep their natural widths throughout the animation.
const reel = document.querySelector(".idea-reel");
if (reel && "ResizeObserver" in globalThis) {
  const pill = reel.closest(".next-kind");
  const labels = [...reel.children];
  const measure = new ResizeObserver(() => {
    const widths = labels.map((label) => label.getBoundingClientRect().width);
    const widest = Math.max(...widths);
    const em = parseFloat(getComputedStyle(reel).fontSize);
    widths.forEach((width, i) => {
      pill.style.setProperty(
        `--inset-${i}`,
        String((widest - width) / em),
      );
    });
  });
  for (const label of labels) measure.observe(label);
}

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
      if (event.target !== sticker) return;
      // Film strips play in ::before. Anything else there is a detail.
      if (!event.pseudoElement || event.animationName === "pixel-frames") {
        stop(sticker);
      }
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
