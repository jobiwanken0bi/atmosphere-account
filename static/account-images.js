// Images can have failed before the module executes or appear after a
// preference change. Try any spare first, then let the surrounding control
// retain its label and size.
function showInitial(image) {
  if (!(image instanceof HTMLImageElement)) return;
  const [spare, ...rest] = (image.dataset.spares ?? "").split(" ");
  if (spare) {
    image.dataset.spares = rest.join(" ");
    image.src = spare;
    return;
  }
  const mark = image.parentElement;
  if (!mark?.dataset.initial) return;
  mark.classList.add("media-missing");
  image.hidden = true;
}

document.addEventListener("error", (event) => showInitial(event.target), true);
for (const image of document.querySelectorAll("[data-initial] > img")) {
  if (image.complete && !image.naturalWidth) showInitial(image);
}
