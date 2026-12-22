Deno.test("login handoff takes over account switches", async () => {
  const source = await Deno.readTextFile(
    new URL("./login-handoff.js", import.meta.url),
  );
  if (!source.includes('"/oauth/login"')) {
    throw new Error("Expected enhanced handoff support for /oauth/login");
  }
  if (!source.includes("action.searchParams.append(name, value)")) {
    throw new Error("Expected a bodyless same-origin POST handoff");
  }
  if (
    !source.includes('form.dataset.loginHandoffNextCurrent === "true"') ||
    !source.includes("globalThis.location.pathname") ||
    !source.includes("globalThis.location.search") ||
    !source.includes("destinationUrl.hash = currentUrl.hash")
  ) {
    throw new Error("Expected account switches to retain the current page");
  }
  if (
    !source.includes('form.getAttribute("action")') ||
    source.includes("new URL(form.action")
  ) {
    throw new Error("Expected submission to use the literal form action");
  }
  if (!source.includes('"x-atmosphere-login-bodyless": "1"')) {
    throw new Error("Expected an explicit bodyless proxy marker");
  }
  if (!source.includes("if (event.defaultPrevented) return")) {
    throw new Error(
      "Expected already-handled form submissions to stay handled",
    );
  }
  if (!source.includes("HANDOFF_TIMEOUT_MS")) {
    throw new Error("Expected a bounded browser handoff");
  }
  if (
    !source.includes("safeNavigationDestination(body.redirectUrl)") ||
    !source.includes("globalThis.location.assign(destination)")
  ) {
    throw new Error(
      "Expected server destinations to be validated before navigation",
    );
  }
  if (
    !source.includes('form.dataset.loginHandoffReplace === "true"') ||
    !source.includes("destination === globalThis.location.href") ||
    !source.includes("globalThis.location.reload()") ||
    !source.includes("globalThis.location.replace(destination)")
  ) {
    throw new Error(
      "Expected account switches to reload in place or replace stale history",
    );
  }
  for (const blocked of ["target.username", 'target.protocol === "https:"']) {
    if (!source.includes(blocked)) {
      throw new Error(`Expected navigation guard: ${blocked}`);
    }
  }
  for (const suffix of [".test", ".invalid", ".example", ".onion"]) {
    if (!source.includes(`host.endsWith("${suffix}")`)) {
      throw new Error(`Expected special-use navigation guard: ${suffix}`);
    }
  }
});

Deno.test("a login only ever moves on to a public website", async () => {
  const source = await Deno.readTextFile(
    new URL("./login-handoff.js", import.meta.url),
  );
  const navigation = new Function(
    "document",
    "globalThis",
    `${source}; return safeNavigationDestination;`,
  )(
    { addEventListener: () => {} },
    {
      addEventListener: () => {},
      location: { href: "https://atmosphereaccount.com/hosts" },
    },
  );
  const host = "https://bsky.social/oauth/authorize?request_uri=one";
  if (navigation(host) !== host) throw new Error("Refused someone’s host");
  for (
    const target of [
      "http://localhost:5173/selected",
      "http://127.0.0.1:5173/selected",
      "http://10.0.0.1/selected",
      "http://0.0.0.0/selected",
      "https://localhost/selected",
      "http://user:secret@localhost/selected",
      "http://example.com/selected",
      "javascript:alert(1)",
    ]
  ) {
    if (navigation(target) !== null) {
      throw new Error(`Accepted an unsafe destination: ${target}`);
    }
  }
});
