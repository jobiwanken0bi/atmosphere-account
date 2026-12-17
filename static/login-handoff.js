const target = document.querySelector("[data-login-handoff-target]");

if (target instanceof HTMLAnchorElement) {
  const destination = safeNavigationDestination(
    target.href,
    target.dataset.loginHandoffLoopback === "true",
  );
  if (destination) globalThis.location.replace(destination);
}

const HANDOFF_PATHS = new Set([
  "/login/select",
  "/oauth/login",
]);
const HANDOFF_TIMEOUT_MS = 12_000;

function isLoopbackNavigationHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(
    /\.$/,
    "",
  );
  if (host === "localhost" || host.endsWith(".localhost") || host === "::1") {
    return true;
  }
  const parts = host.split(".").map(Number);
  return parts.length === 4 &&
    parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255) &&
    parts[0] === 127;
}

function isPrivateNavigationHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(
    /\.$/,
    "",
  );
  if (
    isLoopbackNavigationHost(host) || host.endsWith(".local") ||
    host.endsWith(".internal") || host.endsWith(".home.arpa") ||
    host.endsWith(".test") || host.endsWith(".invalid") ||
    host.endsWith(".example") || host.endsWith(".onion") ||
    host === "0.0.0.0" || host === "::" || host.startsWith("::")
  ) return true;
  const parts = host.split(".").map(Number);
  if (
    parts.length === 4 &&
    parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
  ) {
    const [a, b, c] = parts;
    return a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113) || a >= 224;
  }
  if (!host.includes(":") && !host.includes(".")) return true;
  return host.startsWith("fc") || host.startsWith("fd") ||
    /^fe[89ab]/.test(host) || host.startsWith("ff");
}

function safeNavigationDestination(value, allowLoopbackCallback = false) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const current = new URL(globalThis.location.href);
    const target = new URL(value, current);
    if (target.username || target.password) return null;
    if (target.origin === current.origin) {
      return target.protocol === "http:" || target.protocol === "https:"
        ? target.toString()
        : null;
    }
    if (
      target.protocol === "https:" && !isPrivateNavigationHost(target.hostname)
    ) {
      return target.toString();
    }
    if (
      allowLoopbackCallback && target.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname)
    ) return target.toString();
    if (
      target.protocol === "http:" &&
      isLoopbackNavigationHost(current.hostname) &&
      isLoopbackNavigationHost(target.hostname)
    ) return target.toString();
  } catch {
    // Invalid and active-scheme destinations are rejected below.
  }
  return null;
}

function handoffError(form, message) {
  let error = form.querySelector("[data-login-handoff-error]");
  if (!error) {
    error = document.createElement("p");
    error.className = "signin-form-error";
    error.setAttribute("data-login-handoff-error", "true");
    error.setAttribute("role", "alert");
    form.append(error);
  }
  error.textContent = message;
}

function urlEncodedForm(form) {
  const params = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string") params.append(name, value);
  }
  return params;
}

function formActionUrl(form) {
  const rawAction = form.getAttribute("action")?.trim();
  if (!rawAction) return null;
  try {
    return new URL(rawAction, `${globalThis.location.origin}/`);
  } catch {
    return null;
  }
}

document.addEventListener("submit", async (event) => {
  if (event.defaultPrevented) return;
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;

  const action = formActionUrl(form);
  if (
    !action || action.origin !== globalThis.location.origin ||
    !HANDOFF_PATHS.has(action.pathname)
  ) return;

  event.preventDefault();
  if (form.dataset.loginHandoffPending === "true") return;
  form.dataset.loginHandoffPending = "true";
  form.querySelector("[data-login-handoff-error]")?.remove();

  const submitter = event.submitter instanceof HTMLButtonElement
    ? event.submitter
    : form.querySelector('button[type="submit"]');
  if (submitter instanceof HTMLButtonElement) {
    submitter.disabled = true;
    submitter.setAttribute("aria-busy", "true");
  }

  const controller = new AbortController();
  const timeout = globalThis.setTimeout(
    () => controller.abort(),
    HANDOFF_TIMEOUT_MS,
  );
  try {
    const params = urlEncodedForm(form);
    if (
      form.dataset.loginHandoffNextCurrent === "true" &&
      !params.has("next")
    ) {
      params.set(
        "next",
        `${globalThis.location.pathname}${globalThis.location.search}`,
      );
    }
    for (const [name, value] of params) action.searchParams.append(name, value);
    const response = await fetch(action, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        accept: "application/json",
        "x-atmosphere-login": "1",
        "x-atmosphere-login-bodyless": "1",
      },
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    let destination = body
      ? safeNavigationDestination(
        body.redirectUrl,
        action.pathname === "/login/select",
      )
      : null;
    if (
      destination && form.dataset.loginHandoffNextCurrent === "true" &&
      globalThis.location.hash
    ) {
      const destinationUrl = new URL(destination);
      const currentUrl = new URL(globalThis.location.href);
      if (
        destinationUrl.origin === currentUrl.origin &&
        destinationUrl.pathname === currentUrl.pathname &&
        destinationUrl.search === currentUrl.search &&
        !destinationUrl.hash
      ) {
        destinationUrl.hash = currentUrl.hash;
        destination = destinationUrl.toString();
      }
    }
    if (!response.ok || !destination) {
      throw new Error(
        body && typeof body.error === "string"
          ? body.error
          : "Could not continue with this account.",
      );
    }
    if (form.dataset.loginHandoffReplace === "true") {
      if (destination === globalThis.location.href) {
        globalThis.location.reload();
      } else {
        globalThis.location.replace(destination);
      }
    } else {
      globalThis.location.assign(destination);
    }
  } catch (error) {
    const message = error instanceof DOMException && error.name === "AbortError"
      ? "This is taking too long. Please try again."
      : error instanceof Error
      ? error.message
      : "Could not continue.";
    handoffError(form, message);
    resetHandoff(form);
    if (submitter instanceof HTMLButtonElement) submitter.focus();
    document.dispatchEvent(new CustomEvent("atmo:hide-page-skeleton"));
  } finally {
    globalThis.clearTimeout(timeout);
  }
});

// Keep normal links, including middle-click and opening a new tab. Feedback
// is scoped to the selected row and never holds up a navigation.
let openingLink;
function clearOpeningLink() {
  if (!openingLink) return;
  globalThis.clearTimeout(openingLink.timer);
  openingLink.status.remove();
  openingLink = null;
}

document.addEventListener("click", (event) => {
  if (
    event.defaultPrevented || event.button !== 0 ||
    event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
    !(event.target instanceof Element)
  ) return;
  const link = event.target.closest("a[data-opening]");
  if (!link || link.target && link.target !== "_self") return;
  if (openingLink?.link === link) {
    event.preventDefault();
    return;
  }
  clearOpeningLink();
  const status = document.createElement("span");
  status.className = "signin-link-opening";
  status.setAttribute("role", "status");
  (link.querySelector("[data-opening-slot]") ?? link).append(status);
  status.textContent = link.dataset.opening;
  openingLink = {
    link,
    status,
    timer: globalThis.setTimeout(clearOpeningLink, HANDOFF_TIMEOUT_MS),
  };
});

function resetHandoff(form) {
  delete form.dataset.loginHandoffPending;
  form.dispatchEvent(
    new CustomEvent("atmo:reset-submit-once", { bubbles: true }),
  );
  const button = form.querySelector('button[type="submit"]');
  if (button instanceof HTMLButtonElement) {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}

// The browser may restore a page with its disabled controls still in place.
globalThis.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  clearOpeningLink();
  document.querySelectorAll('form[data-login-handoff-pending="true"]').forEach(
    resetHandoff,
  );
});
