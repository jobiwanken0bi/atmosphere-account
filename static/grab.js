// Pick up the stickers, throw them, and leave them wherever they land.
// This is for a mouse or trackpad. On a touchscreen the same drag scrolls the
// page, and nothing here is needed to use or read it.
const pointer = globalThis.matchMedia("(hover: hover) and (pointer: fine)");
const calm = globalThis.matchMedia("(prefers-reduced-motion: reduce)");
const EDGE = 8;
const offsets = new WeakMap();
let top = 5;

function place(item, x, y) {
  offsets.set(item, { x, y });
  item.style.setProperty("--dx", `${x}px`);
  item.style.setProperty("--dy", `${y}px`);
}

// Keep each item in the window and near its own section. Any further and it
// could slide underneath the next one, out of reach.
function roam(item, at) {
  const box = item.getBoundingClientRect();
  const section = item.closest("section, .join-frame");
  const room = section.getBoundingClientRect();
  const spare = section.matches(".hero") ? -EDGE : 60;
  const left = box.left - at.x;
  const above = box.top - at.y;
  return {
    minX: Math.min(0, EDGE - left),
    maxX: Math.max(0, globalThis.innerWidth - EDGE - box.width - left),
    minY: Math.min(0, room.top - spare - above),
    maxY: Math.max(0, room.bottom + spare - box.height - above),
  };
}

// A sticker left on top of a link or question shouldn't get in its way.
function clickThrough(item, event) {
  const below = document.elementsFromPoint(event.clientX, event.clientY)
    .find((element) => !item.contains(element) && !element.contains(item));
  below?.closest("a, button, summary, label, input, select")?.click();
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function grabbable(item) {
  let start = null;
  let trail = [];
  let frame = 0;
  let released = -Infinity;
  item.classList.add("can-grab");

  function glide(vx, vy) {
    const walls = roam(item, offsets.get(item));
    let last = performance.now();
    const step = (now) => {
      const ms = Math.min(32, now - last);
      last = now;
      let { x, y } = offsets.get(item);
      x += vx * ms;
      y += vy * ms;
      // Lose some speed to the air, and more to the side of the window.
      if (x < walls.minX || x > walls.maxX) vx *= -0.45;
      if (y < walls.minY || y > walls.maxY) vy *= -0.45;
      place(
        item,
        clamp(x, walls.minX, walls.maxX),
        clamp(y, walls.minY, walls.maxY),
      );
      const drag = Math.pow(0.9945, ms);
      vx *= drag;
      vy *= drag;
      if (Math.hypot(vx, vy) > 0.02) frame = requestAnimationFrame(step);
      else item.classList.remove("is-moving");
    };
    frame = requestAnimationFrame(step);
  }

  item.addEventListener("pointerdown", (event) => {
    if (event.button || event.pointerType !== "mouse" || !pointer.matches) {
      return;
    }
    cancelAnimationFrame(frame);
    const at = offsets.get(item) ?? { x: 0, y: 0 };
    start = { x: event.clientX, y: event.clientY, at, held: false };
    trail = [];
  });

  item.addEventListener("pointermove", (event) => {
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.held) {
      // A small wobble is still a click.
      if (Math.hypot(dx, dy) < 5) return;
      start.held = true;
      item.setPointerCapture(event.pointerId);
      item.classList.add("is-held", "is-moving");
      item.style.zIndex = String(++top);
      start.walls = roam(item, start.at);
    }
    const { walls, at } = start;
    place(
      item,
      clamp(at.x + dx, walls.minX, walls.maxX),
      clamp(at.y + dy, walls.minY, walls.maxY),
    );
    const now = performance.now();
    trail.push({ x: event.clientX, y: event.clientY, now });
    trail = trail.filter((point) => now - point.now < 90);
  });

  const release = () => {
    const held = start?.held;
    start = null;
    if (!held) return;
    released = performance.now();
    item.classList.remove("is-held");
    // Don't let the drag count as a click on whatever is underneath.
    const swallow = (event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    item.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => item.removeEventListener("click", swallow, true), 0);
    // Setting it down after a pause isn't a throw.
    const [from] = trail;
    const to = trail.at(-1);
    const ms = to ? to.now - from.now : 0;
    if (calm.matches || ms <= 0 || released - to.now > 50) {
      item.classList.remove("is-moving");
      return;
    }
    glide(
      clamp((to.x - from.x) / ms, -3, 3),
      clamp((to.y - from.y) / ms, -3, 3),
    );
  };
  item.addEventListener("pointerup", release);
  item.addEventListener("pointercancel", release);
  item.addEventListener("dragstart", (event) => event.preventDefault());

  item.addEventListener("click", (event) => {
    if (performance.now() - released > 80) clickThrough(item, event);
  });

  // Double-click to send it home.
  item.addEventListener("dblclick", () => {
    if (!offsets.has(item)) return;
    cancelAnimationFrame(frame);
    item.classList.remove("is-moving");
    place(item, 0, 0);
  });
}

for (
  const item of document.querySelectorAll(
    ".moments .moment, .trinket:not(.walkers *, .road *, .box-cat *), .text-face, .cutscene, .reaction-photo",
  )
) {
  grabbable(item);
}
