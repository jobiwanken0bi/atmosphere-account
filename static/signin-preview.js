const ENHANCED_ATTR = "data-signin-preview-enhanced";
const enhancedForms = new WeakMap();
const enhancedDisclosures = new WeakSet();

function cleanHandle(value) {
  return value.trim().replace(/^@/, "").toLowerCase();
}

function safeAvatarUrl(value) {
  if (typeof value !== "string") return "";
  if (
    value.startsWith("/") || value.startsWith("https://") ||
    value.startsWith("http://")
  ) {
    return value;
  }
  return "";
}

function statusNode(message, loading) {
  const row = document.createElement("div");
  row.className = "signin-form-preview-status";
  if (loading) {
    const spinner = document.createElement("span");
    spinner.className = "signin-form-preview-spinner";
    spinner.setAttribute("aria-hidden", "true");
    row.append(spinner);
  }
  const text = document.createElement("span");
  text.textContent = message;
  row.append(text);
  return row;
}

function matchButton(match, onSelect) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "signin-form-preview-row";

  const avatarUrl = safeAvatarUrl(match.avatarUrl);
  if (avatarUrl) {
    const avatar = document.createElement("img");
    avatar.className = "signin-form-preview-avatar";
    avatar.src = avatarUrl;
    avatar.alt = "";
    avatar.loading = "lazy";
    avatar.decoding = "async";
    button.append(avatar);
  } else {
    const avatar = document.createElement("span");
    avatar.className = "signin-form-preview-avatar";
    avatar.setAttribute("aria-hidden", "true");
    button.append(avatar);
  }

  const meta = document.createElement("span");
  meta.className = "signin-form-preview-meta";
  const name = document.createElement("span");
  name.className = "signin-form-preview-name";
  name.textContent = match.displayName || `@${match.handle}`;
  meta.append(name);
  if (match.displayName) {
    const handle = document.createElement("span");
    handle.className = "signin-form-preview-handle";
    handle.textContent = `@${match.handle}`;
    meta.append(handle);
  }
  button.append(meta);

  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
  });
  button.addEventListener("click", () => {
    onSelect(match);
  });
  return button;
}

function renderSelected(target, match, onClear) {
  if (!target) return;
  const avatarUrl = safeAvatarUrl(match.avatarUrl);
  const avatar = avatarUrl
    ? document.createElement("img")
    : document.createElement("span");
  avatar.className = "signin-form-preview-avatar";
  if (avatarUrl) {
    avatar.src = avatarUrl;
    avatar.alt = "";
    avatar.loading = "lazy";
    avatar.decoding = "async";
  } else {
    avatar.setAttribute("aria-hidden", "true");
  }

  const meta = document.createElement("span");
  meta.className = "signin-form-preview-meta";
  const name = document.createElement("span");
  name.className = "signin-form-preview-name";
  name.textContent = match.displayName || `@${match.handle}`;
  meta.append(name);
  if (match.displayName) {
    const handle = document.createElement("span");
    handle.className = "signin-form-preview-handle";
    handle.textContent = `@${match.handle}`;
    meta.append(handle);
  }

  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "signin-selected-clear";
  clear.setAttribute("aria-label", "Clear selected account");
  clear.textContent = "×";
  clear.addEventListener("click", onClear);

  target.replaceChildren(avatar, meta, clear);
  target.hidden = false;
}

function hideSelected(target) {
  if (!target) return;
  target.hidden = true;
  target.replaceChildren();
}

function renderFormError(form, message) {
  const input = form.querySelector("[data-signin-preview-input]");
  let error = form.querySelector("[data-signin-form-error]");
  if (!error) {
    error = document.createElement("p");
    error.className = "signin-form-error";
    error.setAttribute("data-signin-form-error", "true");
    error.setAttribute("role", "alert");
    error.setAttribute("aria-live", "assertive");
    form.append(error);
  }
  if (input instanceof HTMLInputElement) {
    const errorId = `${input.id || "signin-handle"}-error`;
    error.id = errorId;
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-errormessage", errorId);
    const describedBy = new Set(
      (input.getAttribute("aria-describedby") || "").split(/\s+/).filter(
        Boolean,
      ),
    );
    describedBy.add(errorId);
    input.setAttribute("aria-describedby", [...describedBy].join(" "));
  }
  error.textContent = message;
}

function clearFormError(form) {
  const error = form.querySelector("[data-signin-form-error]");
  const input = form.querySelector("[data-signin-preview-input]");
  if (input instanceof HTMLInputElement && error && error.id) {
    const describedBy = (input.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== error.id);
    if (describedBy.length > 0) {
      input.setAttribute("aria-describedby", describedBy.join(" "));
    } else {
      input.removeAttribute("aria-describedby");
    }
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-errormessage");
  }
  error?.remove();
}

function sameOriginLoginDestination(form) {
  try {
    const current = new URL(globalThis.location.href);
    if (current.protocol !== "https:" && current.protocol !== "http:") {
      return null;
    }
    const target = new URL("/oauth/login", current.origin);
    for (const [name, value] of new FormData(form)) {
      if (typeof value === "string") {
        // append(), rather than set(), preserves repeated capability fields.
        target.searchParams.append(name, value);
      }
    }
    if (
      target.origin !== current.origin || target.pathname !== "/oauth/login"
    ) return null;
    return target.toString();
  } catch {
    return null;
  }
}

function renderAuthorizationLink(form, destination) {
  let notice = form.querySelector("[data-signin-form-error]");
  if (!(notice instanceof HTMLElement)) {
    notice = document.createElement("p");
    notice.className = "signin-form-error";
    notice.setAttribute("data-signin-form-error", "true");
    notice.setAttribute("role", "alert");
    notice.setAttribute("aria-live", "assertive");
    form.append(notice);
  }
  const fallback = document.createElement("a");
  fallback.href = destination;
  fallback.target = "_top";
  fallback.textContent = "Continue to authorization";
  notice.replaceChildren(
    document.createTextNode(
      "Authorization is ready, but it did not open automatically. ",
    ),
    fallback,
  );
}

// A hint is scoped to one exact identifier and DID. It can update an
// in-progress animation, but is never used to construct a destination.
function hostHintFor(form, input) {
  const name = form.querySelector("[data-host-name]");
  const opening = form.querySelector("[data-opening-label]");
  const generic = name?.textContent;
  let current;

  function show(host) {
    if (host) form.dataset.accountHost = host.host;
    else delete form.dataset.accountHost;
    if (name) name.textContent = host?.displayName ?? generic;
    if (opening) {
      opening.textContent = host
        ? `Opening ${host.displayName}…`
        : form.dataset.submittingLabel;
    }
  }

  function clearUnless(value) {
    if (!current || current.query === value) return;
    current.controller.abort();
    current = null;
    show(null);
  }

  async function consider(match) {
    const query = cleanHandle(input.value);
    if (
      !query || !match?.did || (match.handle !== query && match.did !== query)
    ) return;
    if (current?.query === query && current.did === match.did) return;
    clearUnless();
    const controller = new AbortController();
    current = { query, did: match.did, controller };
    if (match.accountHost !== undefined) {
      show(match.accountHost);
      return;
    }
    try {
      const response = await fetch(
        `/api/identity/preview?handle=${
          encodeURIComponent(query)
        }&resolve=host`,
        { signal: controller.signal, headers: { accept: "application/json" } },
      );
      if (!response.ok) return;
      const resolved = (await response.json()).matches?.[0];
      if (
        controller.signal.aborted || !form.isConnected ||
        cleanHandle(input.value) !== query ||
        resolved?.did !== match.did || resolved.handle !== match.handle
      ) return;
      show(resolved.accountHost);
    } catch {
      // Optional decoration. Sign-in never waits for this request.
    }
  }

  return { consider, clearUnless };
}

function enhanceForm(form, index) {
  const input = form.querySelector("[data-signin-preview-input]");
  if (!(input instanceof HTMLInputElement)) return;
  const previewWrap = form.querySelector(".signin-form-preview-wrap");
  if (!(previewWrap instanceof HTMLElement)) return;
  const selectedBox = form.querySelector("[data-signin-selected]");
  const existing = enhancedForms.get(form);
  if (existing) {
    if (
      existing.input === input && existing.previewWrap === previewWrap &&
      existing.selectedBox === selectedBox
    ) {
      // Hydration can remove runtime attributes and nodes while preserving
      // the form/input. Restore the preview without binding a second handler.
      form.setAttribute(ENHANCED_ATTR, "true");
      if (existing.preview.parentNode !== previewWrap) {
        previewWrap.append(existing.preview);
      }
      return;
    }
    existing.dispose();
  }

  form.setAttribute(ENHANCED_ATTR, "true");
  const bindings = new AbortController();
  const loadingLabel = form.dataset.previewLoading || "Searching…";
  const notFoundLabel = form.dataset.previewNotFound ||
    "No matching account found.";
  const submitLabel = form.dataset.submitLabel || "Continue";
  const hint = hostHintFor(form, input);
  const errorLabel = form.dataset.errorLabel ||
    "Login with Atmosphere could not be started. Check the handle or try again shortly.";
  const submitButton = form.querySelector(".signin-form-submit");
  const preview = document.createElement("div");
  preview.id = `signin-handle-preview-${index}`;
  preview.className = "signin-form-preview glass";
  preview.setAttribute("aria-live", "polite");
  preview.hidden = true;
  // Anchor suggestions to the complete handle/action row so results use the
  // full available width instead of being squeezed to the input column.
  previewWrap.append(preview);

  let timer = 0;
  let seq = 0;
  let selectedMatch = null;
  let activeController = null;
  let suppressFocusLookup = false;

  function abortPreviewFetch() {
    if (!activeController) return;
    activeController.abort();
    activeController = null;
  }

  function show() {
    // Stop short of the bottom of the window, or the phone's keyboard. With
    // hardly any room, keep three in view and let the page scroll.
    const { height, offsetTop } = globalThis.visualViewport ??
      { height: globalThis.innerHeight, offsetTop: 0 };
    const room = offsetTop + height -
      previewWrap.getBoundingClientRect().bottom - 20;
    preview.style.setProperty("--room", `${Math.max(room, 155)}px`);
    preview.hidden = false;
  }

  function hide() {
    preview.hidden = true;
  }

  function dismissPreview() {
    clearTimeout(timer);
    abortPreviewFetch();
    seq++;
    hide();
  }

  function restoreInputFocus() {
    suppressFocusLookup = true;
    input.focus();
    suppressFocusLookup = false;
  }

  function clearSelected() {
    selectedMatch = null;
    hideSelected(selectedBox);
  }

  function renderLoading() {
    preview.replaceChildren(statusNode(loadingLabel, true));
    show();
  }

  function renderMiss() {
    preview.replaceChildren(statusNode(notFoundLabel, false));
    show();
  }

  function renderMatches(matches) {
    if (!Array.isArray(matches) || matches.length === 0) {
      renderMiss();
      return;
    }
    const list = document.createElement("div");
    list.className = "signin-form-preview-list";
    for (const match of matches) {
      if (!match || typeof match.handle !== "string") continue;
      list.append(matchButton(match, (selected) => {
        dismissPreview();
        selectedMatch = selected;
        input.value = selected.handle;
        hint.consider(selected);
        hide();
        input.focus();
        renderSelected(selectedBox, selected, () => {
          input.value = "";
          hint.clearUnless();
          clearSelected();
          dismissPreview();
          restoreInputFocus();
        });
      }));
    }
    if (list.children.length === 0) {
      renderMiss();
      return;
    }
    preview.replaceChildren(list);
    show();
  }

  function schedule(value) {
    const query = cleanHandle(value);
    hint.clearUnless(query);
    clearTimeout(timer);
    abortPreviewFetch();
    const mySeq = ++seq;
    if (!selectedMatch || selectedMatch.handle !== query) clearSelected();
    if (!query) {
      hide();
      preview.replaceChildren();
      return;
    }
    if (query.length < 2) {
      hide();
      preview.replaceChildren();
      return;
    }
    renderLoading();
    timer = setTimeout(async () => {
      const controller = new AbortController();
      activeController = controller;
      try {
        const res = await fetch(
          `/api/identity/preview?handle=${encodeURIComponent(query)}`,
          {
            headers: { accept: "application/json" },
            signal: controller.signal,
          },
        );
        const data = await res.json();
        if (mySeq !== seq) return;
        if (data && data.found) {
          renderMatches(data.matches);
          const exact = data.matches?.find((m) =>
            m.handle === query || m.did === query
          );
          if (exact) hint.consider(exact);
        } else {
          renderMiss();
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
        if (mySeq === seq) renderMiss();
      } finally {
        if (activeController === controller) activeController = null;
      }
    }, 150);
  }

  input.addEventListener("input", () => schedule(input.value), {
    signal: bindings.signal,
  });
  input.addEventListener("focus", () => {
    if (!suppressFocusLookup && input.value.trim() && !selectedMatch) {
      schedule(input.value);
    }
  }, { signal: bindings.signal });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) {
      if (event.key === "Escape") event.stopPropagation();
      return;
    }
    if (event.key === "Escape" && !preview.hidden) {
      event.preventDefault();
      event.stopPropagation();
      dismissPreview();
      return;
    }
    if (event.key !== "ArrowDown" || preview.hidden) return;
    const first = preview.querySelector(".signin-form-preview-row");
    if (first instanceof HTMLButtonElement) {
      event.preventDefault();
      first.focus();
    }
  }, { signal: bindings.signal });
  preview.addEventListener("keydown", (event) => {
    const options = Array.from(
      preview.querySelectorAll(".signin-form-preview-row"),
    );
    const current = options.indexOf(document.activeElement);
    let next = current;
    if (event.key === "ArrowDown") {
      next = Math.min(options.length - 1, current + 1);
    } else if (event.key === "ArrowUp") next = Math.max(0, current - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = options.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      dismissPreview();
      restoreInputFocus();
      return;
    } else return;
    if (next >= 0 && options[next] instanceof HTMLButtonElement) {
      event.preventDefault();
      options[next].focus();
    }
  }, { signal: bindings.signal });
  document.addEventListener("pointerdown", (event) => {
    if (!form.contains(event.target)) dismissPreview();
  }, { signal: bindings.signal });
  form.addEventListener("submit", (event) => {
    if (!input.value.trim()) {
      event.preventDefault();
      input.focus();
      return;
    }
    event.preventDefault();
    if (form.dataset.loginHandoffPending === "true") return;
    hint.clearUnless(cleanHandle(input.value));
    dismissPreview();
    clearFormError(form);
    const destination = sameOriginLoginDestination(form);
    if (!destination) {
      renderFormError(form, errorLabel);
      document.dispatchEvent(new CustomEvent("atmo:hide-page-skeleton"));
      return;
    }
    form.dataset.loginHandoffPending = "true";
    const field = input.closest(".signin-handle-field");
    if (field) field.inert = true;
    if (submitButton instanceof HTMLButtonElement) submitButton.disabled = true;

    // A stopped navigation can leave the original document active. Restore
    // controls there and before a page is put in the back/forward cache.
    const timeout = globalThis.setTimeout(restore, 12_000);
    globalThis.addEventListener("pagehide", restore, { once: true });
    function restore() {
      globalThis.clearTimeout(timeout);
      globalThis.removeEventListener("pagehide", restore);
      delete form.dataset.loginHandoffPending;
      if (field) field.inert = false;
      if (submitButton instanceof HTMLButtonElement) {
        submitButton.disabled = false;
      }
    }

    try {
      globalThis.location.assign(destination);
    } catch {
      restore();
      renderAuthorizationLink(form, destination);
      document.dispatchEvent(new CustomEvent("atmo:hide-page-skeleton"));
    }
  }, { signal: bindings.signal });
  enhancedForms.set(form, {
    input,
    previewWrap,
    selectedBox,
    preview,
    dispose() {
      dismissPreview();
      hint.clearUnless();
      bindings.abort();
      preview.remove();
    },
  });
  if (submitButton instanceof HTMLButtonElement) {
    submitButton.textContent = submitLabel;
  }
}

function enhanceDisclosure(details) {
  if (enhancedDisclosures.has(details)) {
    details.dataset.signinDisclosureEnhanced = "true";
    return;
  }
  const summary = details.querySelector("summary");
  const body = details.querySelector("[data-signin-disclosure-body]");
  if (!(summary instanceof HTMLElement) || !(body instanceof HTMLElement)) {
    return;
  }
  details.dataset.signinDisclosureEnhanced = "true";
  enhancedDisclosures.add(details);
  let expanded = details.open;
  let animation = null;

  function finish() {
    details.open = expanded;
    body.inert = !expanded;
    body.style.overflow = "";
    const input = body.querySelector("input[name=handle]");
    if (expanded && input === document.activeElement) {
      input.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
    animation?.cancel();
    animation = null;
  }

  function setExpanded(next) {
    const height = details.open ? body.getBoundingClientRect().height : 0;
    animation?.cancel();
    expanded = next;
    if (!next && body.contains(document.activeElement)) summary.focus();
    details.open = true;
    body.inert = !next;
    if (next) {
      body.querySelector("input[name=handle]")?.focus({ preventScroll: true });
    }
    if (
      globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      typeof body.animate !== "function"
    ) {
      finish();
      return;
    }
    body.style.overflow = "hidden";
    animation = body.animate(
      [{ height: `${height}px`, opacity: next ? 0.4 : 1 }, {
        height: `${next ? body.scrollHeight : 0}px`,
        opacity: next ? 1 : 0,
      }],
      { duration: 220, easing: "cubic-bezier(0.2, 0, 0, 1)", fill: "forwards" },
    );
    animation.onfinish = finish;
  }

  summary.addEventListener("click", (event) => {
    event.preventDefault();
    setExpanded(!expanded);
  });
  body.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.stopPropagation();
    if (event.isComposing) return;
    event.preventDefault();
    setExpanded(false);
  });
  details.addEventListener("toggle", () => {
    // Native/browser-driven toggles can happen before hydration or while a
    // disclosure is idle. Keep the enhancer in sync with the actual element.
    if (!animation || !details.open) {
      animation?.cancel();
      animation = null;
      expanded = details.open;
      body.inert = !expanded;
      body.style.overflow = "";
    }
  });
  body.inert = !expanded;
}

function hasSigninPreviewTargets() {
  return Boolean(
    document.querySelector('[data-signin-disclosure="true"]') ||
      document.querySelector('form.signin-form[data-signin-preview="true"]'),
  );
}

function bootSigninPreviews() {
  document
    .querySelectorAll('[data-signin-disclosure="true"]')
    .forEach((details) => enhanceDisclosure(details));
  document
    .querySelectorAll('form.signin-form[data-signin-preview="true"]')
    .forEach((form, index) => enhanceForm(form, index));
}

if (hasSigninPreviewTargets()) bootSigninPreviews();
setTimeout(bootSigninPreviews, 0);
document.addEventListener("DOMContentLoaded", bootSigninPreviews);

// Portal-based contextual modals are mounted after this module evaluates, so
// observe unconditionally rather than only when a form exists at page load.
let observerTimer = 0;
const observer = new MutationObserver(() => {
  clearTimeout(observerTimer);
  observerTimer = setTimeout(bootSigninPreviews, 25);
});

observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
});
