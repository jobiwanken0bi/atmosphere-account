// One photo in three apps. They take turns until someone chooses one. The
// timer is an animation with nothing to see, so pausing it pauses the tour.
const motion = globalThis.matchMedia("(prefers-reduced-motion: no-preference)");
const photo = document.querySelector(".post-preview");

if (photo) {
  const screen = photo.querySelector(".post-screen");
  const views = [...photo.querySelectorAll('[name="post-view"]')];
  let near = false;
  let chosen = false;

  const sync = () => {
    const playing = near && !chosen && motion.matches;
    photo.classList.toggle("is-touring", playing);
    // Only read out changes that someone asked for.
    screen.setAttribute("aria-live", playing ? "off" : "polite");
  };

  photo.addEventListener("animationend", ({ animationName }) => {
    if (animationName !== "tab-turn") return;
    const next = views[(views.findIndex((v) => v.checked) + 1) % views.length];
    next.checked = true;
    next.dispatchEvent(new Event("change", { bubbles: true }));
  });
  photo.addEventListener("change", ({ isTrusted }) => {
    if (!isTrusted) return;
    chosen = true;
    sync();
  });

  // It stays on their choice until the section has been out of sight.
  new IntersectionObserver(([{ isIntersecting, intersectionRatio }]) => {
    near = intersectionRatio >= 0.5;
    if (!isIntersecting) chosen = false;
    sync();
  }, { threshold: [0, 0.5] }).observe(photo);
  motion.addEventListener("change", sync);
}

const sharing = document.querySelector(".flow-section");
if (sharing) {
  const scene = sharing.querySelector(".space-scene");
  const glass = scene.querySelectorAll(".orb");
  const everyone = sharing.querySelector("#share-public");
  const still = document.querySelector(".still-switch input");
  const fine = globalThis.matchMedia("(pointer: fine)");
  const canMove = () => motion.matches && !still?.checked;

  // The print sits behind the faces. Let them move in opposite directions
  // under the reflection, then settle back when the pointer leaves.
  let frame = 0;
  const rest = () => {
    cancelAnimationFrame(frame);
    scene.style.removeProperty("--glint");
    scene.style.removeProperty("--drift-x");
    scene.style.removeProperty("--drift-y");
  };
  scene.addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (
      !fine.matches || pointerType === "touch" || everyone.checked || !canMove()
    ) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const bounds = scene.getBoundingClientRect();
      const x = (clientX - bounds.left) / bounds.width - 0.5;
      const y = (clientY - bounds.top) / bounds.height - 0.5;
      scene.style.setProperty("--drift-x", `${x * 0.4}em`);
      scene.style.setProperty("--drift-y", `${y * 0.3}em`);
      scene.style.setProperty("--glint", `${14 * (x - y)}deg`);
    });
  }, { passive: true });
  scene.addEventListener("pointerleave", rest);

  // A Space can change again before the previous gesture has finished.
  const effects = new Set();
  const play = (element, frames, options) => {
    const effect = element.animate(frames, options);
    effects.add(effect);
    effect.onfinish = () => {
      effects.delete(effect);
      if (element.classList.contains("orb-drop")) element.remove();
      if (!effects.size) scene.classList.remove("is-popping");
    };
  };
  const stop = () => {
    rest();
    for (const effect of effects) effect.cancel();
    effects.clear();
    scene.classList.remove("is-popping");
    scene.querySelectorAll(".orb-drop").forEach((drop) => drop.remove());
  };
  motion.addEventListener("change", stop);
  still?.addEventListener("change", stop);

  const pop = () => {
    scene.classList.add("is-popping");
    // The hole starts by the upper right reflection. The film recedes
    // across the sphere in 170 ms after a short stretch.
    for (const side of glass) {
      play(side, [
        { scale: "1", opacity: 1, "--orb-opening": "-2%" },
        {
          scale: "1.045 0.98",
          opacity: 1,
          "--orb-opening": "-2%",
          offset: 0.3,
        },
        { scale: "1.07", opacity: 1, "--orb-opening": "69%", offset: 0.9 },
        { scale: "1.075", opacity: 0, "--orb-opening": "82%" },
      ], { duration: 240 });
    }

    // Each bead leaves as the opening reaches its part of the rim.
    // Use the glass artwork at a smaller size, with a little gravity.
    for (let i = 0; i < 16; i++) {
      const angle = (i - 2) * Math.PI / 8;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      // The mask starts at (72%, 28%), and the visible rim is at 49%.
      const distance = Math.hypot(0.49 * x - 0.22, 0.49 * y + 0.22);
      const bead = document.createElement("span");
      bead.className = "orb-drop";
      bead.style.width = `${0.35 + (i * 5 % 7) * 0.09}em`;
      scene.append(bead);
      const travel = 0.85 + (i * 7 % 5) * 0.36;
      const at = (t, scale, opacity) => {
        const radius = 6.55 + travel * t;
        const dx = x * radius;
        const dy = y * radius + 1.8 * t * (t - 0.5);
        return {
          offset: t,
          transform: `translate(${dx}em, ${dy}em) scale(${scale})`,
          opacity,
        };
      };
      play(bead, [
        at(0, 0.4, 0),
        at(0.14, 1, 1),
        at(0.55, 0.88, 0.95),
        at(1, 0.15, 0),
      ], { delay: 72 + distance * 210, duration: 340 + i % 3 * 48 });
    }
  };

  sharing.addEventListener("change", ({ target }) => {
    // The mock switches for Everyone stay on, with no change of audience.
    if (everyone.checked && target !== everyone) return;
    stop();
    if (!canMove()) return;
    if (everyone.checked) {
      pop();
      return;
    }
    for (const side of glass) {
      play(side, {
        scale: ["1", "1.05 0.96", "0.975 1.025", "1.01 0.99", "1"],
      }, { duration: 620, composite: "accumulate" });
    }
  });
}
