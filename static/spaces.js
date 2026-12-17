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

// Who it's for, and which apps. The bubble gives a little when someone or
// something goes through it.
const sharing = document.querySelector(".flow-section");
const bubble = sharing?.querySelectorAll(".orb");
sharing?.addEventListener("change", () => {
  if (!motion.matches || sharing.querySelector("#share-public").checked) return;
  for (const side of bubble) {
    side.animate({
      scale: ["1", "1.05 0.96", "0.975 1.025", "1.01 0.99", "1"],
    }, { duration: 620, composite: "accumulate" });
  }
});
