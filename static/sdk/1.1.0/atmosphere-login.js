(function () {
  const script = document.currentScript;
  const defaultOrigin =
    script && script.getAttribute("data-atmosphere-origin") ||
    "https://login.atmosphereaccount.com";
  const STATE_PREFIX = "atmosphere_login_state:";
  // Long enough to make an account on the way.
  const STATE_MAX_AGE_MS = 60 * 60 * 1000;
  const MAX_STATE_STORAGE_ENTRIES = 40;
  const BUTTON_ENHANCED_ATTR = "data-atmosphere-login-enhanced";
  const BUTTON_SELECTOR = "[data-atmosphere-login]";
  const GIVE_UP_WAITING_MS = 10 * 1000;
  const VERSION = "1.1.0";
  const MARK_PATH =
    "M22.383 16A6.383 6.383 0 1 0 21.328 19.515A5.915 5.915 0 0 0 32 16A6.42 6.42 0 0 0 29.046 10.596A6.42 6.42 0 0 0 21.404 2.954A6.42 6.42 0 0 0 10.596 2.954A6.42 6.42 0 0 0 2.954 10.596A6.42 6.42 0 0 0 2.954 21.404A6.42 6.42 0 0 0 10.596 29.046A6.42 6.42 0 0 0 21.793 28.347A1.106 1.106 0 0 0 19.797 27.393A4.207 4.207 0 0 1 12.153 27.283A1.106 1.106 0 0 0 10.742 26.699A4.207 4.207 0 0 1 5.301 21.258A1.106 1.106 0 0 0 4.717 19.847A4.207 4.207 0 0 1 4.717 12.153A1.106 1.106 0 0 0 5.301 10.742A4.207 4.207 0 0 1 10.742 5.301A1.106 1.106 0 0 0 12.153 4.717A4.207 4.207 0 0 1 19.847 4.717A1.106 1.106 0 0 0 21.258 5.301A4.207 4.207 0 0 1 26.699 10.742A1.106 1.106 0 0 0 27.283 12.153A4.207 4.207 0 0 1 29.787 16A3.702 3.702 0 0 1 22.383 16ZM20.17 16A4.17 4.17 0 1 1 11.83 16A4.17 4.17 0 1 1 20.17 16Z";

  function randomState() {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(
      /=+$/,
      "",
    );
  }

  /** The picker answers with a tidied client ID, so compare them that way. */
  function tidyClientId(clientId) {
    try {
      const url = new URL(clientId);
      url.hash = "";
      return url.toString();
    } catch {
      return clientId;
    }
  }

  function legacyStorageKey(clientId) {
    return `${STATE_PREFIX}${tidyClientId(clientId)}`;
  }

  function stateStorageKey(clientId, state) {
    return `${legacyStorageKey(clientId)}:${state}`;
  }

  function parseStoredState(raw) {
    if (!raw) return null;
    try {
      const value = JSON.parse(raw);
      if (
        !value ||
        typeof value !== "object" ||
        typeof value.state !== "string" ||
        typeof value.createdAt !== "number" ||
        !Number.isFinite(value.createdAt)
      ) {
        return null;
      }
      return value;
    } catch {
      return null;
    }
  }

  function pruneStoredStates(nowMs) {
    try {
      const storage = globalThis.sessionStorage;
      if (!storage || typeof storage.key !== "function") return;
      const keys = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key && key.startsWith(STATE_PREFIX)) keys.push(key);
      }
      const fresh = [];
      for (const key of keys) {
        const stored = parseStoredState(storage.getItem(key));
        if (!stored || nowMs - stored.createdAt > STATE_MAX_AGE_MS) {
          storage.removeItem(key);
        } else {
          fresh.push({ key, createdAt: stored.createdAt });
        }
      }
      fresh.sort((a, b) => b.createdAt - a.createdAt);
      for (const stale of fresh.slice(MAX_STATE_STORAGE_ENTRIES)) {
        storage.removeItem(stale.key);
      }
    } catch {
      // State pruning is best-effort; login should continue without storage.
    }
  }

  function buildUrl(options) {
    if (!options || !options.clientId) {
      throw new Error("Login with Atmosphere requires clientId");
    }
    if (!options.returnUri) {
      throw new Error("Login with Atmosphere requires returnUri");
    }
    const state = options.state || randomState();
    const origin = options.atmosphereOrigin || defaultOrigin;
    const url = new URL("/login/select", origin);
    url.searchParams.set("client_id", options.clientId);
    url.searchParams.set("return_uri", options.returnUri);
    url.searchParams.set("state", state);
    if (options.scope) url.searchParams.set("scope", options.scope);
    if (options.create) url.searchParams.set("prompt", "create");
    if (options.signup) url.searchParams.set("signup", "host");
    return { url: url.toString(), state };
  }

  function continueWithAtmosphere(options) {
    const built = buildUrl(options);
    try {
      const now = Date.now();
      pruneStoredStates(now);
      const storedState = JSON.stringify({
        state: built.state,
        createdAt: now,
      });
      globalThis.sessionStorage.setItem(
        stateStorageKey(options.clientId, built.state),
        storedState,
      );
      globalThis.sessionStorage.setItem(
        legacyStorageKey(options.clientId),
        storedState,
      );
      pruneStoredStates(now);
    } catch {
      // The app's own server may be the one checking the state.
    }
    if (options.popup) {
      console.info(
        "Login with Atmosphere no longer opens a popup. It uses this tab instead.",
      );
    }
    globalThis.location.href = built.url;
    return { state: built.state, url: built.url };
  }

  /** `data-atmosphere-login="create"` is for making a new account. */
  function isCreate(button) {
    return button.getAttribute("data-atmosphere-login") === "create";
  }

  function readButtonOptions(button) {
    return {
      clientId: button.getAttribute("data-client-id"),
      returnUri: button.getAttribute("data-return-uri"),
      create: isCreate(button),
      signup: button.hasAttribute("data-signup"),
      scope: button.getAttribute("data-scope") || undefined,
      state: button.getAttribute("data-state") || undefined,
      atmosphereOrigin: button.getAttribute("data-atmosphere-origin") ||
        defaultOrigin,
      popup: button.getAttribute("data-mode") === "popup" ||
        button.getAttribute("data-popup") === "true",
    };
  }

  /** Whether this browser started that login lately. Each answer counts once,
   * but the login stays open for a while, so someone can go Back from their
   * host and choose another account. */
  function startedHere(clientId, state, token) {
    try {
      const storage = globalThis.sessionStorage;
      const key = stateStorageKey(clientId, state);
      const stored = parseStoredState(
        storage.getItem(key) || storage.getItem(legacyStorageKey(clientId)),
      );
      // The end of its signature is enough to know an answer again.
      const mark = token && token.slice(-43);
      if (
        !stored || stored.state !== state ||
        Date.now() - stored.createdAt > STATE_MAX_AGE_MS ||
        (token && stored.used?.includes(mark))
      ) return false;
      if (token) {
        const used = [...(stored.used || []), mark];
        storage.setItem(key, JSON.stringify({ ...stored, used }));
      }
      return true;
    } catch {
      return false;
    }
  }

  function consumeSelection(options = {}) {
    const params = new URL(globalThis.location.href).searchParams;
    const token = params.get("selection_token");
    const state = params.get("state");
    const paramClientId = params.get("client_id");
    const clientId = options.clientId || paramClientId;
    if (!state || !clientId) return null;
    if (!token) {
      // The app's own OAuth can say this too. Leave its answer for the app.
      if (
        params.get("error") === "access_denied" && startedHere(clientId, state)
      ) {
        if (options.clearUrl !== false) clearSelectionFromUrl();
        if (options.onCancel) options.onCancel();
      }
      return null;
    }
    if (
      paramClientId && tidyClientId(paramClientId) !== tidyClientId(clientId)
    ) {
      throw new Error("Login with Atmosphere client_id mismatch");
    }
    if (options.expectedState && options.expectedState !== state) {
      throw new Error("Login with Atmosphere state mismatch");
    }
    // Without this, a link could choose the account for whoever opens it.
    if (!startedHere(clientId, state, token) && !options.expectedState) {
      throw new Error("login was not started in this browser");
    }
    const selection = {
      token,
      state,
      clientId,
      did: params.get("did"),
      handle: params.get("handle"),
      // Instead of an account, for an app that starts signups itself.
      signupHost: params.get("signup_host"),
      issuer: params.get("iss"),
    };
    if (options.clearUrl !== false) clearSelectionFromUrl();
    return selection;
  }

  function clearSelectionFromUrl() {
    if (!globalThis.history || !globalThis.history.replaceState) return;
    try {
      const url = new URL(globalThis.location.href);
      for (
        const key of [
          "selection_token",
          "client_id",
          "state",
          "did",
          "handle",
          "signup_host",
          "iss",
          "error",
        ]
      ) {
        url.searchParams.delete(key);
      }
      globalThis.history.replaceState(
        globalThis.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    } catch {
      // Keeping the callback URL is safer than breaking app routing.
    }
  }

  function atmosphereMark() {
    const svgNamespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNamespace, "svg");
    svg.setAttribute("viewBox", "0 0 32 32");
    svg.setAttribute("width", "20");
    svg.setAttribute("height", "20");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svgNamespace, "path");
    path.setAttribute("fill", "currentColor");
    path.setAttribute("fill-rule", "evenodd");
    path.setAttribute("clip-rule", "evenodd");
    path.setAttribute("d", MARK_PATH);
    svg.append(path);
    return svg;
  }

  function setWaiting(button, waiting) {
    // A link can't be disabled, so its click handler checks this instead.
    if ("disabled" in button) button.disabled = waiting;
    if (waiting) button.setAttribute("aria-busy", "true");
    else button.removeAttribute("aria-busy");
    button.setAttribute(
      "data-atmosphere-state",
      waiting ? "loading" : "ready",
    );
  }

  /** Open the connection early, so the picker is quicker to arrive. */
  function warmUp(origin) {
    try {
      const href = new URL(origin).origin;
      if (warmed.has(href)) return;
      warmed.add(href);
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = href;
      document.head.append(link);
    } catch {
      // It only saves time.
    }
  }

  function announce(button, type, detail) {
    button.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }));
  }

  function enhanceButton(button) {
    if (button.getAttribute(BUTTON_ENHANCED_ATTR) === "true") return;
    button.setAttribute(BUTTON_ENHANCED_ATTR, "true");
    // A link to the app's own login address already knows where to go.
    const isLink = button.tagName === "A" && button.hasAttribute("href");
    if (button.tagName === "BUTTON" && !button.getAttribute("type")) {
      button.type = "button";
    }
    const plain = button.getAttribute("data-atmosphere-theme") === "none";
    if (!plain) button.classList.add("atmosphere-login-button");
    if (!button.textContent.trim()) {
      const label = document.createElement("span");
      label.textContent = isCreate(button)
        ? "Create an Account"
        : "Login with Atmosphere";
      button.replaceChildren(label);
    }
    // Leave a button alone if the app already put its own icon in it.
    if (!plain && !button.querySelector("img, svg")) {
      button.prepend(atmosphereMark());
    }
    const origin = button.getAttribute("data-atmosphere-origin") ||
      defaultOrigin;
    for (const type of ["pointerenter", "touchstart", "focus"]) {
      button.addEventListener(type, () => warmUp(origin), {
        once: true,
        passive: true,
      });
    }
    button.addEventListener("click", (event) => {
      const newTab = event.metaKey || event.ctrlKey || event.shiftKey ||
        event.altKey;
      if (isLink && (newTab || event.defaultPrevented)) return;
      if (button.getAttribute("aria-busy") === "true") {
        event.preventDefault();
        return;
      }
      if (!isLink) event.preventDefault();
      setWaiting(button, true);
      setTimeout(() => setWaiting(button, false), GIVE_UP_WAITING_MS);
      if (isLink) return;
      try {
        const { url, state } = continueWithAtmosphere(
          readButtonOptions(button),
        );
        announce(button, "atmosphere-login:start", { url, state });
      } catch (error) {
        setWaiting(button, false);
        button.setAttribute("data-atmosphere-state", "error");
        const message = error instanceof Error ? error.message : String(error);
        console.error(message);
        announce(button, "atmosphere-login:error", { error: message });
      }
    });
  }

  const BUTTON_CSS = `
    .atmosphere-login-button {
      --atmosphere-login-fill: #16181d;
      --atmosphere-login-hover: #2c3038;
      --atmosphere-login-text: #fff;
      --atmosphere-login-line: transparent;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      min-height: 44px;
      margin: 0;
      padding: 0 18px;
      border: 1px solid var(--atmosphere-login-line);
      border-radius: var(--atmosphere-login-radius, 10px);
      background: var(--atmosphere-login-fill);
      color: var(--atmosphere-login-text);
      font: 500 15px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      touch-action: manipulation;
    }
    .atmosphere-login-button[data-atmosphere-theme="light"] {
      --atmosphere-login-fill: #fff;
      --atmosphere-login-hover: #f3f4f6;
      --atmosphere-login-text: #16181d;
      --atmosphere-login-line: #d5d8de;
    }
    @media (prefers-color-scheme: dark) {
      .atmosphere-login-button[data-atmosphere-theme="auto"] {
        --atmosphere-login-fill: #fff;
        --atmosphere-login-hover: #e4e6ea;
        --atmosphere-login-text: #16181d;
      }
    }
    .atmosphere-login-button:hover {
      background: var(--atmosphere-login-hover);
      transition: background-color 120ms ease;
    }
    .atmosphere-login-button:focus-visible {
      outline: 2px solid #2f6fed;
      outline-offset: 2px;
    }
    .atmosphere-login-button[aria-busy="true"] {
      cursor: progress;
      opacity: 0.7;
    }
    .atmosphere-login-button svg {
      flex: none;
    }
    @media (prefers-reduced-motion: reduce) {
      .atmosphere-login-button:hover {
        transition: none;
      }
    }
  `;

  let styled = false;
  function addStyles() {
    if (styled) return;
    styled = true;
    try {
      // Works even where the site's security policy forbids inline styles.
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(BUTTON_CSS);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    } catch {
      const style = document.createElement("style");
      style.textContent = BUTTON_CSS;
      document.head.append(style);
    }
  }

  /** Dress every button on the page that hasn't been dressed yet. */
  function refresh() {
    const buttons = document.querySelectorAll(
      `${BUTTON_SELECTOR}:not([${BUTTON_ENHANCED_ATTR}])`,
    );
    if (buttons.length === 0) return;
    addStyles();
    buttons.forEach(enhanceButton);
  }

  function boot() {
    refresh();
    // Apps that change pages without reloading add their buttons later.
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        refresh();
      });
    }).observe(document.documentElement, { childList: true, subtree: true });
    // The Back button can bring this page back exactly as it was left.
    addEventListener("pageshow", (event) => {
      if (!event.persisted) return;
      document.querySelectorAll(`${BUTTON_SELECTOR}[aria-busy="true"]`)
        .forEach((button) => setWaiting(button, false));
    });
  }

  const warmed = new Set();

  globalThis.AtmosphereLogin = {
    version: VERSION,
    buildUrl,
    continue: continueWithAtmosphere,
    continueWithAtmosphere,
    consumeSelection,
    refresh,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
