// The handle wheel. It's a list of radio buttons that scrolls, so all this does
// is keep the row in the middle and the one that's chosen the same.
const wheel = document.getElementById("handle-wheel");
const rows = wheel?.querySelector(".wheel-rows");

if (rows && "showPopover" in wheel) {
  const field = document.querySelector('[popovertarget="handle-wheel"]');
  const choices = [...rows.querySelectorAll("input")];
  const calm = globalThis.matchMedia("(prefers-reduced-motion: reduce)");
  const rowHeight = () => choices[0].parentElement.offsetHeight;
  const nearest = (top) =>
    Math.max(0, Math.min(choices.length - 1, Math.round(top / rowHeight())));
  let goal = null;
  let settling = 0;
  let drag = null;

  // The arrow keys carry on from whichever row has the focus.
  const choose = (index) => {
    choices[index].checked = true;
    if (rows.contains(document.activeElement)) {
      choices[index].focus({ preventScroll: true });
    }
  };
  const roll = (index, behavior = calm.matches ? "instant" : "smooth") => {
    const top = index * rowHeight();
    goal = Math.abs(rows.scrollTop - top) > 1 ? top : null;
    rows.scrollTo({ top, behavior });
  };

  // Once it stops, whatever is under the glass is the answer. Safari has no
  // scrollend event in older versions, so wait for the scrolling to go quiet.
  const settle = () => {
    if (drag || !wheel.matches(":popover-open")) return;
    // A slow phone can pause partway through a turn.
    if (goal !== null && Math.abs(rows.scrollTop - goal) > 1) return;
    goal = null;
    rows.classList.remove("is-turning");
    choose(nearest(rows.scrollTop));
  };
  rows.addEventListener("scroll", () => {
    if (!wheel.matches(":popover-open")) return;
    clearTimeout(settling);
    settling = setTimeout(settle, 120);
  }, { passive: true });
  // Commit a manual spin while the rows still have height. A click or key
  // already chose its target, even if the wheel is still rolling to it.
  wheel.addEventListener("beforetoggle", ({ newState }) => {
    if (newState !== "closed") return;
    clearTimeout(settling);
    if (goal === null && rowHeight()) {
      choices[nearest(rows.scrollTop)].checked = true;
    }
    goal = null;
    drag = null;
    rows.classList.remove("is-turning");
  });
  // A finger on the wheel wins over a turn that's still finishing.
  for (const touch of ["wheel", "touchstart"]) {
    rows.addEventListener(touch, () => goal = null, { passive: true });
  }
  rows.addEventListener(
    "change",
    ({ target }) => roll(choices.indexOf(target)),
  );
  rows.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      wheel.hidePopover();
      return;
    }
    // Some browsers stop at the first and last radio. Complete the turn
    // before Enter can close the wheel, leaving normal navigation native.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    const up = event.key === "ArrowUp" && event.target === choices[0];
    const down = event.key === "ArrowDown" && event.target === choices.at(-1);
    if (!up && !down) return;
    event.preventDefault();
    const index = up ? choices.length - 1 : 0;
    choose(index);
    roll(index, "instant");
  });

  wheel.addEventListener("toggle", ({ newState }) => {
    if (newState !== "open") return;
    const index = choices.findIndex((choice) => choice.checked);
    roll(index, "instant");
    choices[index].focus({ preventScroll: true });
    // On a phone it comes up from the bottom. Bring the field up above it, unless
    // that would only put it behind the bar at the top.
    if (getComputedStyle(wheel).bottom !== "0px") return;
    const box = field.getBoundingClientRect();
    const bar = document.getElementById("main-nav")?.getBoundingClientRect();
    const space = globalThis.innerHeight - wheel.offsetHeight - 16;
    if (box.bottom > space && space - box.height > (bar?.bottom ?? 0)) {
      globalThis.scrollBy({
        top: box.bottom - space,
        behavior: calm.matches ? "instant" : "smooth",
      });
    }
  });

  // A mouse can take hold of it and give it a spin too.
  rows.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button) return;
    drag = { y: event.clientY, top: rows.scrollTop, trail: [], moved: false };
  });
  rows.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const distance = event.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(distance) < 5) return;
      drag.moved = true;
      goal = null;
      rows.setPointerCapture(event.pointerId);
      rows.classList.add("is-turning");
    }
    rows.scrollTop = drag.top - distance;
    drag.trail = [...drag.trail, { y: event.clientY, at: event.timeStamp }]
      .filter(({ at }) => event.timeStamp - at < 90);
  });
  const letGo = (event) => {
    const last = drag;
    drag = null;
    if (!last?.moved) return;
    // Stopping before letting go isn't a spin.
    const from = last.trail[0];
    const to = last.trail.at(-1);
    const ms = to.at - from.at;
    const spinning = ms > 0 && event.timeStamp - to.at < 50;
    const speed = spinning ? (from.y - to.y) / ms : 0;
    const index = nearest(rows.scrollTop + speed * 180);
    choose(index);
    roll(index);
    if (goal === null) settle();
    // Letting go isn't a click on the row underneath.
    const swallow = (click) => click.preventDefault();
    rows.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => rows.removeEventListener("click", swallow, true), 0);
  };
  rows.addEventListener("pointerup", letGo);
  rows.addEventListener("pointercancel", letGo);
}
