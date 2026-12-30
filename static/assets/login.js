/**
 * The login screens apps send people to. They work without this: it finds
 * handles as they're typed, says what's happening, and narrows down hosts.
 */
const GIVE_UP_MS = 12_000;
const all = (selector, from = document) => [...from.querySelectorAll(selector)];
const find = (selector, from = document) => from.querySelector(selector);

// A picture that won't load gives way to the letter underneath it. Some have
// others to try first.
function nextPicture(image) {
  const [spare, ...rest] = (image.dataset.spares ?? "").split(" ");
  image.dataset.spares = rest.join(" ");
  if (spare) image.src = spare;
  else image.remove();
}
document.addEventListener("error", (event) => {
  if (event.target.matches?.("img[data-spares]")) nextPicture(event.target);
}, true);
for (const image of all("img[data-spares]")) {
  if (image.loading !== "lazy" && image.complete && !image.naturalWidth) {
    nextPicture(image);
  }
}

// One thing at a time: say where they're going and hold everything else until
// the next page comes, it takes too long, or they come back.
let waiting;
function wait(control, label, ...message) {
  const before = [...label.childNodes];
  control.setAttribute("aria-busy", "true");
  label.setAttribute("role", "status");
  label.replaceChildren(...message);
  document.body.dataset.waiting = "";
  waiting = {
    timer: setTimeout(stopWaiting, GIVE_UP_MS),
    undo() {
      control.removeAttribute("aria-busy");
      label.removeAttribute("role");
      label.replaceChildren(...before);
      delete document.body.dataset.waiting;
    },
  };
}
function stopWaiting() {
  if (!waiting) return;
  clearTimeout(waiting.timer);
  waiting.undo();
  waiting = null;
}
addEventListener("pageshow", (event) => event.persisted && stopWaiting());

document.addEventListener("click", (event) => {
  const link = event.target.closest?.("a[data-busy]");
  if (
    !link || event.defaultPrevented || event.button || event.altKey ||
    event.ctrlKey || event.metaKey || event.shiftKey
  ) return;
  if (waiting) event.preventDefault();
  else wait(link, find("[data-busy-label]", link), link.dataset.busy);
});

const back = find("[data-go-back]");
if (back && history.length > 1) {
  back.hidden = false;
  back.addEventListener("click", () => history.back());
}

const handleForm = find("[data-handle-form]");
if (handleForm) findHandles(handleForm);
const hostChooser = find("[data-hosts]");
if (hostChooser) searchHosts(hostChooser);

function findHandles(form) {
  const input = form.elements.handle;
  const host = find("[data-host]", form);
  const anyHost = host.textContent;
  const button = find("button", form);
  const field = find(".field", form);
  // The last stop in the row of pictures at the top.
  const ahead = find("[data-host-picture]");
  const aheadAtFirst = find("img", ahead);
  const list = document.createElement("ul");
  list.id = "handles";
  list.className = "found";
  list.hidden = true;
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Matching accounts");
  field.append(list);
  for (
    const [name, value] of Object.entries({
      role: "combobox",
      "aria-autocomplete": "list",
      "aria-controls": list.id,
      "aria-expanded": "false",
    })
  ) input.setAttribute(name, value);

  let matches = [];
  let active = -1;
  let timer;
  let looking;
  const typed = () => input.value.trim().replace(/^@/, "").toLowerCase();

  async function preview(handle, extra = "") {
    looking?.abort();
    looking = new AbortController();
    const response = await fetch(
      `/api/identity/preview?handle=${encodeURIComponent(handle)}${extra}`,
      { headers: { accept: "application/json" }, signal: looking.signal },
    );
    return response.ok ? (await response.json()).matches ?? [] : [];
  }

  function point(at) {
    active = at;
    all("li", list).forEach((option, index) => {
      option.setAttribute("aria-selected", String(index === at));
      if (index === at) option.scrollIntoView({ block: "nearest" });
    });
    if (at < 0) input.removeAttribute("aria-activedescendant");
    else input.setAttribute("aria-activedescendant", `handle-${at}`);
  }

  function show(found) {
    matches = found;
    list.replaceChildren(...found.map(option));
    list.hidden = !found.length;
    input.setAttribute("aria-expanded", String(!list.hidden));
    point(-1);
  }

  function faceOf(match) {
    const face = document.createElement("span");
    face.className = "face";
    face.setAttribute("aria-hidden", "true");
    const letter = document.createElement("span");
    letter.textContent = match.handle[0].toUpperCase();
    face.append(letter);
    if (/^https:\/\//.test(match.avatarUrl ?? "")) {
      const picture = new Image(32, 32);
      picture.alt = "";
      picture.referrerPolicy = "no-referrer";
      picture.dataset.spares = "";
      picture.src = match.avatarUrl.replace("/avatar/", "/avatar_thumbnail/");
      face.append(picture);
    }
    return face;
  }

  // Their picture takes the place of the @ once it's clear who they mean.
  function recognize(match) {
    // The list is in there too, with pictures of its own.
    find(":scope > .face", field)?.remove();
    if (match) field.prepend(faceOf(match));
  }

  function option(match, at) {
    const item = document.createElement("li");
    item.id = `handle-${at}`;
    item.setAttribute("role", "option");
    const who = document.createElement("span");
    who.className = "who";
    const name = document.createElement("strong");
    name.textContent = match.handle;
    who.append(name);
    if (match.displayName) {
      const called = document.createElement("span");
      called.textContent = match.displayName;
      who.append(called);
    }
    item.append(faceOf(match), who);
    return item;
  }

  // Which host they'll log in at: its name and logo if we know it, and its
  // address if we don't. This is only ever to read. Where they're really sent
  // is worked out by the server once they continue.
  function nameHost(known) {
    const name = known ? known.name ?? known.address : anyHost;
    if (host.textContent === name) return;
    const logo = (size) => {
      const picture = new Image(size, size);
      picture.alt = "";
      picture.dataset.spares = "";
      picture.src = known.picture;
      return picture;
    };
    host.translate = !known;
    host.replaceChildren(...known?.picture ? [logo(16)] : [], name);
    find("img", ahead)?.remove();
    const shown = known?.picture ? logo(44) : !known && aheadAtFirst;
    if (shown) ahead.append(shown);
    if (known && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const changed of [host, ahead]) {
        changed.animate([{ opacity: 0 }, { opacity: 1 }], 180);
      }
    }
  }

  // Asking also gets our server ready to send them there.
  async function settleOn({ handle, did }) {
    try {
      const [exact] = await preview(handle, "&resolve=login");
      if (typed() !== handle || !exact) return;
      if (!did || exact.did === did) nameHost(exact.loginHost);
      // The handle is someone else's now, so that isn't their picture.
      else recognize(null);
    } catch { /* Nice to know, but nothing waits for it. */ }
  }

  function choose(match) {
    clearTimeout(timer);
    input.value = match.handle;
    recognize(match);
    show([]);
    input.focus();
    settleOn(match);
  }

  input.addEventListener("input", () => {
    clearTimeout(timer);
    looking?.abort();
    nameHost(null);
    recognize(null);
    input.removeAttribute("aria-invalid");
    find(".wrong", form)?.remove();
    const handle = typed();
    if (handle.length < 2) return show([]);
    timer = setTimeout(async () => {
      try {
        const found = (await preview(handle)).slice(0, 5);
        if (typed() !== handle || document.activeElement !== input) return;
        const exact = found.find((match) => match.handle === handle);
        // Once it's all there, the list is only in the way of the button.
        show(exact ? [] : found);
        recognize(exact);
        if (exact) settleOn(exact);
      } catch { /* They can always type the whole thing. */ }
    }, 160);
  });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing || list.hidden) return;
    const last = matches.length - 1;
    if (event.key === "ArrowDown") point(active < last ? active + 1 : 0);
    else if (event.key === "ArrowUp") point(active > 0 ? active - 1 : last);
    else if (event.key === "Enter" && active >= 0) choose(matches[active]);
    else if (event.key === "Escape") show([]);
    else return;
    event.preventDefault();
  });
  input.addEventListener("blur", () => show([]));
  // Keeps the cursor in the box, so the list is still there to be clicked.
  list.addEventListener("pointerdown", (event) => event.preventDefault());
  list.addEventListener("mousedown", (event) => event.preventDefault());
  list.addEventListener("click", (event) => {
    const at = all("li", list).indexOf(event.target.closest("li"));
    if (at >= 0) choose(matches[at]);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (waiting) return;
    if (!typed()) return input.focus();
    clearTimeout(timer);
    looking?.abort();
    show([]);
    const query = new URLSearchParams(new FormData(form));
    query.set("handle", typed());
    const logo = find("img", host)?.cloneNode() ?? "";
    wait(button, find("span", button), logo, `Opening ${host.textContent}…`);
    location.assign(`/oauth/login?${query}`);
  });

  if (typed() && !input.hasAttribute("aria-invalid")) {
    settleOn({ handle: typed() });
  }

  // Ready to type, unless that would throw a keyboard over the page.
  const hidden = form.closest("details:not([open])");
  if (!hidden && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    input.focus({ preventScroll: true });
    if (input.hasAttribute("aria-invalid")) input.select();
  }
  form.closest("details")?.addEventListener("toggle", (event) => {
    if (event.target.open) {
      input.focus({ preventScroll: true });
      form.scrollIntoView({ block: "nearest" });
    }
  });
}

function searchHosts(hosts) {
  const search = find("[data-hosts-search]", hosts);
  if (!search) return;
  search.hidden = false;
  const box = find("input", search);
  const rows = all("[data-host-row]", hosts);
  const lists = all("[data-hosts-list]", hosts);
  const heading = find("[data-hosts-heading]", hosts);
  const none = find("[data-hosts-none]", hosts);
  let timer;

  function show(matches) {
    const shown = rows.filter((row) => !(row.hidden = !matches(row)));
    for (const list of lists) {
      list.hidden = !shown.some((row) => list.contains(row));
      const more = find("details", list);
      if (!more) continue;
      more.open = Boolean(box.value.trim());
      more.parentElement.hidden = !shown.some((row) => more.contains(row));
    }
    if (heading) heading.hidden = lists.at(-1).hidden;
    return shown.length;
  }

  box.addEventListener("input", () => {
    clearTimeout(timer);
    const query = box.value.trim().toLowerCase();
    const words = query.split(/\s+/);
    const found = show((row) =>
      words.every((word) => row.dataset.words.includes(word))
    );
    none.hidden = true;
    if (found) return;
    // The server forgives spelling and knows what words mean.
    timer = setTimeout(async () => {
      const names = await fetch(
        `${hosts.dataset.hosts}q=${encodeURIComponent(query)}`,
        { headers: { accept: "application/json" } },
      ).then((response) => response.json())
        .then((body) => body.hosts.map((host) => host.host), () => []);
      if (box.value.trim().toLowerCase() !== query) return;
      none.hidden = show((row) => names.includes(row.dataset.hostRow)) > 0;
    }, 200);
  });
}
