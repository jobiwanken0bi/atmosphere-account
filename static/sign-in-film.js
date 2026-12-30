// The link works on its own. Only request the film when someone opens it.
function setupFilm(root) {
  const link = root.querySelector(".film-preview");
  const dialog = root.querySelector("dialog");
  if (!dialog.showModal) return;

  const phone = dialog.querySelector(".film-phone");
  const preview = link.querySelector(".film-phone");
  const movie = phone.querySelector("video");
  const done = phone.querySelector(".film-done");
  const play = phone.querySelector(".film-key");
  const sound = phone.querySelector(".film-sound");
  const read = phone.querySelector(".film-read");
  const words = phone.querySelector(".film-words");
  const seek = phone.querySelector(".film-seek");
  const time = phone.querySelector(".film-time");

  link.setAttribute("aria-haspopup", "dialog");

  // Match the little phone's center, tilt and size at either end.
  function zoom(opening) {
    if (
      globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !phone.animate
    ) return;
    const from = preview.getBoundingClientRect();
    const to = phone.getBoundingClientRect();
    const x = from.left + from.width / 2 - to.left - to.width / 2;
    const y = from.top + from.height / 2 - to.top - to.height / 2;
    const transform = getComputedStyle(preview).transform;
    const small = `translate(${x}px, ${y}px) scale(${
      preview.offsetWidth / to.width
    }) ${transform}`;
    return phone.animate([{ transform: small }, { transform: "none" }], {
      duration: opening ? 470 : 290,
      direction: opening ? "normal" : "reverse",
      easing: "cubic-bezier(.23,.89,.21,1)",
    });
  }

  function syncPlay() {
    const state = movie.ended ? "replay" : movie.paused ? "play" : "pause";
    play.dataset.state = state;
    play.setAttribute("aria-label", play.dataset[state]);
  }

  const clock = (seconds) => "0:" + String(seconds).padStart(2, "0");
  function syncTime() {
    seek.value = movie.currentTime;
    seek.setAttribute("aria-valuetext", clock(Math.floor(movie.currentTime)));
    seek.style.setProperty("--progress", (100 * seek.value / seek.max) + "%");
    time.textContent = clock(
      Math.ceil(Math.max(0, Number(seek.max) - movie.currentTime)),
    );
  }

  function transcript(show) {
    words.hidden = !show;
    read.setAttribute("aria-expanded", String(show));
    if (show) {
      movie.pause();
      words.scrollTop = 0;
      words.focus({ preventScroll: true });
    }
  }

  function start() {
    transcript(false);
    // Some browsers require a second tap for playback with sound.
    movie.play().catch(syncPlay);
  }

  function toggle() {
    if (movie.error) {
      movie.load();
      words.querySelector("[role=status]").hidden = true;
    }
    if (movie.paused) start();
    else movie.pause();
  }

  link.addEventListener("click", (event) => {
    if (
      event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.altKey
    ) return;
    event.preventDefault();
    if (dialog.open) return;
    dialog.showModal();
    zoom(true);
    movie.poster = preview.querySelector("img").src;
    if (!movie.src || movie.error) movie.src = link.href;
    else movie.currentTime = 0;
    words.querySelector("[role=status]").hidden = true;
    syncTime();
    start();
  });

  // The login screens link straight to the film.
  if (location.hash === `#${root.id}`) link.click();

  async function close() {
    if (!dialog.open || dialog.classList.contains("closing")) return;
    movie.pause();
    dialog.classList.add("closing");
    phone.getAnimations().forEach((a) => a.cancel());
    const animation = zoom(false);
    if (animation) await animation.finished.catch(() => {});
    movie.pause();
    dialog.close();
    dialog.classList.remove("closing");
    link.focus({ preventScroll: true });
  }

  done.addEventListener("click", close);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.target === seek || event.target === words) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      movie.currentTime += event.key === "ArrowLeft" ? -5 : 5;
    }
  });
  play.addEventListener("click", toggle);
  movie.addEventListener("click", toggle);
  read.addEventListener("click", () => transcript(words.hidden));
  sound.addEventListener("click", () => {
    movie.muted = !movie.muted;
    sound.classList.toggle("muted", movie.muted);
    sound.setAttribute(
      "aria-label",
      movie.muted ? sound.dataset.unmute : sound.dataset.mute,
    );
  });
  seek.addEventListener("input", () => {
    transcript(false);
    movie.currentTime = Number(seek.value);
  });
  movie.addEventListener("timeupdate", syncTime);
  for (const event of ["play", "pause", "ended"]) {
    movie.addEventListener(event, syncPlay);
  }
  movie.addEventListener("error", () => {
    if (!dialog.open) return;
    words.querySelector("[role=status]").hidden = false;
    transcript(true);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) movie.pause();
  });
}

for (const film of document.querySelectorAll(".signin-film")) setupFilm(film);
