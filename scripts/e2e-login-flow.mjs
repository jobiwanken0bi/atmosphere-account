import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chromium } from "playwright";
import { smokeLoginScreens } from "./e2e-login-screens.mjs";

const requestedPort = Number.parseInt(process.env.E2E_PORT ?? "5173", 10);
if (
  !Number.isSafeInteger(requestedPort) || requestedPort < 1 ||
  requestedPort > 65_535
) {
  throw new Error("E2E_PORT must be a valid TCP port");
}
const ORIGIN = `http://127.0.0.1:${requestedPort}`;
const LOGIN_ORIGIN = `http://localhost:${requestedPort}`;
const SERVER_READY_TIMEOUT_MS = 45_000;
// "site" or "login" runs half of this, so the halves can run side by side.
const PART = process.env.E2E_PART ?? "all";
if (!["all", "site", "login"].includes(PART)) {
  throw new Error("E2E_PART must be site or login");
}

async function main() {
  const tempDir = mkdtempSync(join(tmpdir(), "atmosphere-login-e2e-"));
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const kid = "login-e2e";
  const privateJwk = JSON.stringify({
    ...privateKey.export({ format: "jwk" }),
    alg: "ES256",
    use: "sig",
    kid,
  });
  const publicJwk = JSON.stringify({
    ...publicKey.export({ format: "jwk" }),
    alg: "ES256",
    use: "sig",
    kid,
  });
  const server = spawn(
    "deno",
    process.env.E2E_COMPILED === "1"
      ? [
        "serve",
        "-A",
        "--host",
        "127.0.0.1",
        "--port",
        String(requestedPort),
        "_fresh/server.js",
      ]
      : ["task", "dev", "--host", "127.0.0.1", "--port", String(requestedPort)],
    {
      env: {
        ...process.env,
        ATMOSPHERE_DB_BACKEND: "turso",
        TURSO_DATABASE_URL: `file:${tempDir}/e2e.db`,
        FRESH_PUBLIC_SITE_URL: ORIGIN,
        // Keep the login hostname distinct so login-domain routing is exercised
        // without classifying every app route as a login-host route.
        FRESH_PUBLIC_LOGIN_URL: LOGIN_ORIGIN,
        OAUTH_PRIVATE_JWK: privateJwk,
        OAUTH_PUBLIC_JWK: publicJwk,
        OAUTH_KID: kid,
        SESSION_SECRET: "atmosphere-login-browser-e2e-only",
        DENO_ENV: "development",
        ATMOSPHERE_ENABLE_DEV_LOGIN: "1",
      },
      stdio: "inherit",
    },
  );

  let browser = null;
  try {
    await waitForServer(server);
    console.log("[e2e:login] server ready; launching Chromium");
    browser = await chromium.launch({
      channel: "chromium",
      headless: true,
      timeout: 15_000,
    });
    if (PART !== "login") {
      await smokePublicExperience(browser);
      await smokeHostListSearch(browser);
      await smokeIndependentRegistration(browser);
      await smokeDocsAccessibility(browser);
      await smokeActionHoverColors(browser);
      await smokeEarlyAvatarFailure(browser);
    }
    if (PART === "site") return;
    await smokeSiteSignIn(browser);
    await smokeLongSuggestions(browser);
    console.log("[e2e:login] Chromium launched; opening picker");
    const page = await browser.newPage();
    page.setDefaultTimeout(10_000);
    page.setDefaultNavigationTimeout(15_000);
    const requests = [];
    page.on("request", (request) => requests.push(request.url()));

    const pickerResponse = await page.goto(
      `${ORIGIN}/dev/login-picker?current=local-picker.test`,
    );
    if (pickerResponse?.headers()["content-language"] !== "en") {
      throw new Error(
        "picker response did not declare its negotiated language",
      );
    }
    const documentLocale = await page.locator("html").evaluate((element) => ({
      lang: element.lang,
      dir: element.dir,
    }));
    if (documentLocale.lang !== "en" || documentLocale.dir !== "ltr") {
      throw new Error(
        `picker document locale metadata is invalid: ${
          JSON.stringify(documentLocale)
        }`,
      );
    }
    await smokeLoginScreens(browser, page, { ORIGIN, LOGIN_ORIGIN });
    console.log("[e2e:login] picker loaded; selecting local account");
    const selectedAccount = page.locator("a.row").filter({
      hasText: "local-picker.test",
    });
    if (await selectedAccount.count() !== 1) {
      throw new Error("local picker account was not rendered exactly once");
    }

    await Promise.all([
      page.waitForURL(
        `${ORIGIN}/examples/atmosphere-login/app?signed_in=1&oauth=dev_simulated`,
      ),
      selectedAccount.click(),
    ]);
    console.log("[e2e:login] OAuth handoff completed; verifying requests");

    const callbackRequest = requests.find((url) => {
      const parsed = new URL(url);
      return parsed.pathname === "/examples/atmosphere-login/callback" &&
        parsed.searchParams.has("selection_token");
    });
    const oauthStartRequest = requests.find((url) =>
      new URL(url).pathname === "/examples/atmosphere-login/oauth/start"
    );
    if (!callbackRequest) {
      throw new Error("browser did not receive a signed selection callback");
    }
    if (!oauthStartRequest) {
      throw new Error("verified callback did not redirect into OAuth start");
    }
    const resultPanel = page.locator("[data-example-result]");
    const finalState = resultPanel.getByText("Local dev account selected", {
      exact: false,
    });
    if (!await finalState.isVisible()) {
      throw new Error("example app did not reach its post-OAuth session state");
    }
    if (!await resultPanel.getByText("local-picker.test").isVisible()) {
      throw new Error("final app session did not retain the selected account");
    }

    console.log(
      "[e2e:login] ok picker selection -> signed callback verification -> OAuth start -> app session",
    );
  } finally {
    await browser?.close().catch(() => {});
    if (server.exitCode === null) server.kill("SIGTERM");
    await Promise.race([
      once(server, "exit"),
      new Promise((resolve) => setTimeout(resolve, 5_000)),
    ]).catch(() => {});
    rmSync(tempDir, { recursive: true, force: true });
  }
}

// A host hint may arrive while the browser is already leaving. Hold only
// the optional lookup and prove that the real login starts independently.
async function smokeHostHandoff(page) {
  const account = {
    did: "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa",
    handle: "custom.example",
  };
  let releaseHost;
  const gate = new Promise((resolve) => {
    releaseHost = resolve;
  });
  await page.route("**/api/identity/preview?*", async (route) => {
    const resolve = new URL(route.request().url()).searchParams.has("resolve");
    if (resolve) await gate;
    const accountHost = resolve
      ? { host: "eurosky.social", displayName: "Eurosky" }
      : undefined;
    await route.fulfill({
      json: { found: true, matches: [{ ...account, accountHost }] },
    });
  });
  await page.route(
    "**/oauth/login?*",
    (route) => route.fulfill({ status: 204 }),
  );
  const input = page.locator(".signin-form-input");
  const opening = page.locator(".signin-opening");
  const lookup = page.waitForRequest("**/api/identity/preview?*resolve=host*");
  await input.fill(account.handle);
  await lookup;
  await page.emulateMedia({ reducedMotion: "reduce" });
  try {
    const login = page.waitForRequest("**/oauth/login?*", { timeout: 3000 });
    await input.press("Enter");
    await login;
    if (
      !await opening.isVisible() ||
      await opening.innerText() !== "Opening sign-in…" ||
      await opening.evaluate((node) =>
        node.getAnimations({ subtree: true }).length
      )
    ) {
      throw new Error("delayed host lookup affected login or reduced motion");
    }
  } finally {
    releaseHost();
  }
  await opening.getByText("Opening Eurosky…", { exact: true }).waitFor();
  await page.evaluate(() => {
    globalThis.dispatchEvent(
      new PageTransitionEvent("pagehide", { persisted: true }),
    );
    globalThis.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
  });
  if (
    await opening.isVisible() ||
    !await page.locator(".signin-form-submit").isEnabled()
  ) {
    throw new Error("returning to sign-in left the user stuck");
  }
  await input.fill("other");
  if (await page.locator("[data-account-host]").count()) {
    throw new Error("edited handle kept stale branding");
  }
}

// Taking an account off this browser keeps where this sign-in was going.
async function smokeEditSavedAccounts(page) {
  const rows = page.locator(".saved-picking .signin-account-row");
  const before = await rows.count();
  await page.evaluate(() => globalThis.samePage = true);
  const edit = page.locator(".edit-toggle input");
  await page.getByRole("checkbox", { name: "Edit saved accounts" }).waitFor();
  await edit.focus();
  await page.keyboard.press("Space");
  const remove = page.getByRole("button", {
    name: "Remove @you.eurosky.social from this browser",
  });
  await remove.waitFor({ state: "visible" });
  if (
    await rows.first().isVisible() ||
    !await page.evaluate(() => globalThis.samePage)
  ) throw new Error("Edit left the list in place or reloaded the page");
  // Drawn small, but the whole height of the bar around it can be tapped.
  await assertMinimumTarget(page, ".edit-toggle", 28);
  await Promise.all([page.waitForURL(/[?&]edit=1/), remove.click()]);
  if (!await edit.isChecked()) throw new Error("removing one ended Edit");
  if (new URL(page.url()).searchParams.get("next") !== "/account") {
    throw new Error("removing an account lost where sign-in was going");
  }
  await edit.press("Space");
  if (
    await rows.count() !== before - 1 ||
    await page.getByText("you.eurosky.social").count()
  ) throw new Error("the account is still saved in this browser");
  console.log("[e2e:login] ok Edit removes a saved account in place");
}

/** Enough people with similar names to reach past the bottom of the window. */
const otherMatches = Array.from({ length: 7 }, (_, index) => ({
  did: `did:plc:${String.fromCharCode(98 + index).repeat(24)}`,
  handle: `other-${index}.test`,
  displayName: `Other ${index}`,
}));

/** Nothing trims the end of the list or shows through on top of it. */
async function assertSuggestionsInFull(page, label) {
  const problem = await page.locator(".signin-form-preview:visible")
    .evaluate((list) => {
      const inView = list.getBoundingClientRect().bottom <= innerHeight;
      if (!inView) list.scrollIntoView({ block: "end", behavior: "instant" });
      const { left, right, top, bottom } = list.getBoundingClientRect();
      for (let y = top + 6; y < bottom; y += 12) {
        for (const x of [left + 12, (left + right) / 2, right - 12]) {
          const there = document.elementFromPoint(x, y);
          if (!list.contains(there)) {
            return `${there?.className ?? "nothing"} at ${x}, ${y}`;
          }
        }
      }
      return bottom - top < 150 ? "too short" : "";
    });
  if (problem) throw new Error(`${label} suggestions are cut off: ${problem}`);
}

async function smokeLongSuggestions(browser) {
  for (
    const [width, height] of [[320, 640], [390, 844], [1280, 720], [1440, 1000]]
  ) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(10_000);
    try {
      await page.route("**/api/identity/preview?*", (route) =>
        route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({ found: true, matches: otherMatches }),
        }));
      await page.goto(`${ORIGIN}/signin`);
      const input = page.getByRole("textbox", { name: "Atmosphere Handle" });
      // The script that looks people up may still be on its way.
      await page.waitForSelector("[data-signin-preview-enhanced]");
      await input.fill("other");
      await page.getByRole("button", { name: /Other 0/ }).waitFor();
      await assertSuggestionsInFull(page, `${width}x${height}`);
    } finally {
      await page.close();
    }
  }
  console.log("[e2e:login] ok long lists of suggestions show in full");
}

// The site's own sign-in, for hosts and developers.
async function smokeSiteSignIn(browser) {
  // The local fixture uses separate public and login hostnames. Seed its
  // fictional accounts on both, as if they had been saved here.
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const signIn = `${LOGIN_ORIGIN}/signin?choose=another&next=%2Faccount`;
  const seedAccounts = async (into, tab) => {
    await tab.goto(`${ORIGIN}/dev/login-picker?current=local-picker.test`);
    const cookies = await into.cookies(ORIGIN);
    await into.addCookies(
      cookies.map((cookie) => ({ ...cookie, domain: "localhost" })),
    );
  };
  await seedAccounts(context, page);
  await page.goto(signIn);
  const hostLookups = [];
  await page.route("**/api/identity/preview?*", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const resolveHost = params.get("resolve") === "host";
    if (resolveHost) hostLookups.push(params.get("handle"));
    if (
      new URL(route.request().url()).searchParams.get("handle")?.startsWith(
        "delayed",
      )
    ) {
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        found: true,
        matches: [{
          did: "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa",
          handle: "preview-picker.test",
          displayName: "Preview account",
          accountHost: resolveHost
            ? { host: "bsky.network", displayName: "Bluesky" }
            : undefined,
        }, ...otherMatches],
      }),
    }).catch(() => {});
  });
  const disclosure = page.locator("details.signin-account-entry");
  const summary = disclosure.locator("summary");
  const input = disclosure.getByRole("textbox", {
    name: "Atmosphere Handle",
    exact: true,
  });
  let escapeReachedDialog = false;
  await page.exposeFunction("reportEscapeToDialog", () => {
    escapeReachedDialog = true;
  });
  await page.evaluate(() => {
    document.addEventListener("keydown", (event) => {
      if (
        event.key === "Escape" &&
        event.target.closest("[data-signin-disclosure-body]")
      ) globalThis.reportEscapeToDialog();
    });
  });
  await disclosure.waitFor();
  await page.waitForFunction(() =>
    document.querySelector("[data-signin-disclosure]")?.dataset
      .signinDisclosureEnhanced === "true"
  );
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    if (width <= 390) {
      const handles = page.locator(
        ".saved-picking .signin-account-copy .atmosphere-handle-text",
      );
      const readable = await handles.evaluateAll((items) =>
        items.length > 0 &&
        items.every((item) => item.scrollWidth <= item.clientWidth + 1)
      );
      if (!readable) throw new Error(`Saved handle cut off at ${width}px`);
    }
    await summary.click();
    await input.waitFor({ state: "visible" });
    await page.waitForFunction(() =>
      document.activeElement?.getAttribute("name") === "handle"
    );
    if (
      new URL(page.url()).pathname !== "/signin" ||
      !await page.locator(".saved-picking .signin-account-row").first()
        .isVisible()
    ) {
      throw new Error(
        "inline entry replaced the saved accounts or navigated away",
      );
    }
    if (
      await page.getByText("Enter your account handle", { exact: true })
        .count() ||
      await page.getByText("Already use Bluesky?", { exact: true }).count()
    ) throw new Error("redundant sign-in copy returned");
    await page.waitForFunction(() =>
      document.querySelector("[data-signin-disclosure-body]").getAnimations()
        .length === 0
    );
    await assertPageShell(page, "expanded sign-in");
    await assertMinimumTarget(page, "details.signin-account-entry summary", 44);
    const lastAccount = await page.locator(
      ".saved-picking .signin-account-row",
    ).last()
      .boundingBox();
    const toggleBox = await summary.boundingBox();
    const handleBox = await input.boundingBox();
    const continueBox = await disclosure.getByRole("button", {
      name: "Continue",
      exact: true,
    }).boundingBox();
    const createBox = await disclosure.locator(".signin-create-account-link")
      .boundingBox();
    const labelBox = await disclosure.locator("label").boundingBox();
    if (
      toggleBox.y < lastAccount.y + lastAccount.height ||
      toggleBox.y - (lastAccount.y + lastAccount.height) > 24 ||
      Math.abs(handleBox.y - continueBox.y) > 1 ||
      continueBox.x < handleBox.x + handleBox.width ||
      createBox.y - (handleBox.y + handleBox.height) < 8 ||
      labelBox.width > 1 || labelBox.height > 1
    ) {
      throw new Error(
        "account entry has a wide gap, visible label or stacked/touching actions: " +
          JSON.stringify({
            width,
            lastAccount,
            toggleBox,
            handleBox,
            continueBox,
            createBox,
            labelBox,
          }),
      );
    }
    const lookupsBefore = hostLookups.length;
    await input.fill("preview");
    const suggestion = disclosure.getByRole("button", {
      name: /Preview account/,
    });
    await suggestion.waitFor({ state: "visible" });
    await assertSuggestionsInFull(page, `saved accounts ${width}px`);
    const suggestionBox = await suggestion.boundingBox();
    const unobstructed = await suggestion.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return node.contains(
        document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        ),
      );
    });
    if (!unobstructed || suggestionBox.width < handleBox.width) {
      throw new Error(
        "typeahead is clipped or does not use the handle/action row",
      );
    }
    if (lookupsBefore !== hostLookups.length) {
      throw new Error("fuzzy search resolved a host before selection");
    }
    await input.press("ArrowDown");
    await suggestion.press("Enter");
    if (await input.inputValue() !== "preview-picker.test") {
      throw new Error("keyboard typeahead selection did not fill the handle");
    }
    await disclosure.locator(
      '[data-account-host="bsky.network"] [data-host-name]',
    ).waitFor();
    if (
      hostLookups.length !== lookupsBefore + 1 ||
      hostLookups.at(-1) !== "preview-picker.test" ||
      await disclosure.locator("[data-host-name]").textContent() !==
        "Bluesky"
    ) throw new Error("selection did not identify its host");
    await page.waitForTimeout(250);
    if (await suggestion.isVisible()) {
      throw new Error("typeahead reopened after selecting an account");
    }
    await disclosure.getByRole("button", { name: "Clear selected account" })
      .click();
    if (
      await input.inputValue() ||
      await disclosure.locator("[data-account-host]").count()
    ) {
      throw new Error("selected account or host did not clear");
    }
    if (width === 390) {
      for (const dismissal of ["escape", "outside"]) {
        const pendingLookup = page.waitForRequest((request) =>
          new URL(request.url()).searchParams.get("handle") ===
            `delayed-${dismissal}`
        );
        await input.fill(`delayed-${dismissal}`);
        await pendingLookup;
        if (dismissal === "escape") await input.press("Escape");
        else {await page.getByRole("heading", {
            name: "Saved Accounts",
            exact: true,
          }).click();}
        await page.waitForTimeout(500);
        if (await disclosure.locator(".signin-form-preview").isVisible()) {
          throw new Error("pending typeahead reopened after " + dismissal);
        }
      }
      await input.fill("preview");
      await suggestion.waitFor({ state: "visible" });
      await input.press("ArrowDown");
      await suggestion.press("Escape");
      await page.waitForTimeout(250);
      if (
        await suggestion.isVisible() ||
        !await input.evaluate((node) => node === document.activeElement)
      ) {
        throw new Error(
          "suggestion Escape reopened lookup or lost input focus",
        );
      }
      await input.fill("");
    }
    await input.dispatchEvent("keydown", { key: "Escape", isComposing: true });
    if (!await disclosure.evaluate((node) => node.open)) {
      throw new Error("IME Escape collapsed account entry");
    }
    await input.press("Escape");
    await page.waitForFunction(() =>
      !document.querySelector("details.signin-account-entry").open
    );
    if (escapeReachedDialog) {
      throw new Error(
        "disclosure Escape reached the surrounding dialog handler",
      );
    }
    await summary.press("Enter");
    await input.waitFor({ state: "visible" });
    await page.waitForFunction(() =>
      document.querySelector("[data-signin-disclosure-body]").getAnimations()
        .length === 0
    );
    await summary.click();
    await page.waitForFunction(() =>
      !document.querySelector("details.signin-account-entry").open
    );
  }
  await summary.click();
  await summary.click();
  await summary.click();
  await page.waitForFunction(() =>
    document.querySelector("details.signin-account-entry").open &&
    document.querySelector("[data-signin-disclosure-body]").getAnimations()
        .length === 0
  );
  await input.fill("interrupted.example");
  await summary.click();
  await page.waitForFunction(() =>
    !document.querySelector("details.signin-account-entry").open
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await summary.click();
  if (
    await page.locator("[data-signin-disclosure-body]").evaluate((node) =>
      node.getAnimations().length
    ) !== 0
  ) throw new Error("reduced motion animated disclosure");
  await input.fill("new-account.example");
  await summary.click();
  await summary.click();
  if (await input.inputValue() !== "new-account.example") {
    throw new Error("disclosure cleared handle input");
  }
  const oauthRequest = page.waitForRequest((request) =>
    new URL(request.url()).pathname === "/oauth/login"
  );
  await page.route(
    "**/oauth/login?*",
    (route) => route.fulfill({ status: 204 }),
  );
  await disclosure.getByRole("button", { name: "Continue", exact: true })
    .click();
  const started = new URL((await oauthRequest).url());
  if (
    started.searchParams.get("next") !== "/account" ||
    started.searchParams.has("continuation") ||
    started.searchParams.get("choose") !== "another" ||
    started.searchParams.get("handle") !== "new-account.example"
  ) throw new Error("inline entry lost where this sign-in was going");
  await page.unroute("**/oauth/login?*");
  await page.unroute("**/api/identity/preview?*");
  await page.goto(signIn);
  await smokeEditSavedAccounts(page);
  await context.close();

  const direct = await browser.newPage();
  try {
    let composingEscapeReachedDialog = false;
    await direct.exposeFunction("reportDirectImeEscape", () => {
      composingEscapeReachedDialog = true;
    });
    await direct.goto(signIn);
    await direct.waitForFunction(() =>
      document.querySelector("form[data-signin-preview-enhanced=true]")
    );
    if (await direct.locator("details.signin-account-entry").count()) {
      throw new Error("direct IME fixture unexpectedly has a disclosure");
    }
    await direct.evaluate(() => {
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") globalThis.reportDirectImeEscape();
      });
    });
    await direct.locator(".signin-form-input").dispatchEvent("keydown", {
      key: "Escape",
      isComposing: true,
    });
    if (composingEscapeReachedDialog) {
      throw new Error("direct handle IME Escape reached dialog handler");
    }
    await smokeHostHandoff(direct);
  } finally {
    await direct.close();
  }

  const delayed = await browser.newContext();
  try {
    const early = await delayed.newPage();
    let releaseEnhancer;
    const gate = new Promise((resolve) => {
      releaseEnhancer = resolve;
    });
    await early.route("**/signin-preview.js*", async (route) => {
      await gate;
      await route.continue();
    });
    await seedAccounts(delayed, early);
    await early.goto(signIn, { waitUntil: "commit" });
    await early.locator("details.signin-account-entry summary").click();
    releaseEnhancer();
    await early.waitForFunction(() =>
      document.querySelector("[data-signin-disclosure]")?.dataset
        .signinDisclosureEnhanced === "true"
    );
    if (
      !await early.locator(".signin-form-input").isVisible() ||
      await early.locator("[data-signin-disclosure-body]").evaluate((node) =>
        node.inert
      )
    ) throw new Error("enhancement lost a native disclosure open");
    await early.locator("details.signin-account-entry summary").click();
    await early.waitForFunction(() =>
      !document.querySelector("details.signin-account-entry").open
    );
  } finally {
    await delayed.close();
  }

  const noJs = await browser.newContext({ javaScriptEnabled: false });
  try {
    const native = await noJs.newPage();
    await seedAccounts(noJs, native);
    await native.goto(signIn);
    await native.locator("details.signin-account-entry summary").click();
    if (!await native.locator(".signin-form-input").isVisible()) {
      throw new Error("generic sign-in disclosure failed without JavaScript");
    }
  } finally {
    await noJs.close();
  }
  console.log(
    "[e2e:login] ok the site’s own sign-in: account entry, keyboard, phone/desktop, reduced motion and no-JS fallback",
  );
}

async function smokeIndependentRegistration(browser) {
  const page = await browser.newPage({ viewport: { width: 333, height: 844 } });
  page.setDefaultTimeout(10000);
  const catalogRequests = [];
  page.on("request", (req) => {
    const u = new URL(req.url());
    if (
      u.hostname === "atstore.fyi" || u.hostname.endsWith(".atstore.fyi") ||
      /^\/(?:apps|explore|api\/apps|api\/appview\/apps)(?:\/|$)/.test(
        u.pathname,
      )
    ) catalogRequests.push(u.pathname);
  });
  try {
    await openSuccessfulPage(page, ORIGIN + "/dev/app-account");
    await assertPageShell(page, "developer identity on mobile");
    await page.locator('input[name="name"]').fill("Field Notes");
    await page.locator('input[name="homepage"]').fill(
      "https://field.example.org/",
    );
    await page.getByRole("button", { name: "Continue to client setup" })
      .click();
    await page.getByText("Login identity saved.", { exact: true }).waitFor();
    await assertPageShell(page, "client setup on mobile");
    await page.locator('input[name="client_id"]').fill(
      "https://field.example.org/client.json",
    );
    await page.locator('textarea[name="allowed_return_uris"]').fill(
      "https://field.example.org/callback\nhttps://field.example.org/callback?mode=popup",
    );
    await page.getByRole("button", { name: "Add Environment", exact: true })
      .click();
    await page.getByText("Login environment added.", { exact: true }).waitFor();
    await assertPageShell(page, "registered environment on mobile");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("link", { name: "Edit login identity" }).click();
    await page.locator('input[name="name"]').fill("Field Journal");
    await page.getByRole("button", { name: "Save Identity", exact: true })
      .click();
    await page.getByText("Login identity saved.", { exact: true }).waitFor();
    await assertPageShell(page, "updated login identity");
    if (
      !await page.getByRole("heading", { name: "Field Journal", exact: true })
        .isVisible() || catalogRequests.length
    ) throw new Error("Login setup must update independently of ATStore");
    console.log(
      "[e2e:login] ok new developer identity, two callbacks and identity edit without catalog requests",
    );
  } finally {
    await page.close();
  }
}

async function smokePublicExperience(browser) {
  console.log(
    "[e2e:login] checking public journeys at phone and desktop widths",
  );
  const page = await browser.newPage({
    viewport: { width: 333, height: 844 },
  });
  page.setDefaultTimeout(10_000);
  page.setDefaultNavigationTimeout(15_000);

  try {
    for (const path of ["/", "/hosts"]) {
      await openSuccessfulPage(page, `${ORIGIN}${path}`);
      await assertPageShell(page, path);
      if (path === "/") {
        const loops = page.locator(".moments [data-loop]");
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const playing = (state, count) =>
          loops.evaluateAll(
            (els, [expected, count]) => {
              const shown = els.filter((el) => el.checkVisibility());
              return shown.length === count && shown.every((el) => {
                const animations = el.getAnimations({ subtree: true }).filter(
                  (a) => a.effect.getTiming().iterations === Infinity,
                );
                const minimum = el.classList.contains("chat-orb") ? 3 : 1;
                return animations.length >= minimum &&
                  animations.every((a) => a.playState === expected);
              });
            },
            [state, count],
          );
        // One switch in the footer holds every loop still.
        const still = page.getByRole("checkbox", { name: "Pause the GIFs" });
        // Phones only show two of the five.
        for (const [width, count] of [[1440, 5], [333, 2]]) {
          await page.setViewportSize({ width, height: 844 });
          for (
            const [key, state] of [[null, "running"], ["Space", "paused"]]
          ) {
            if (key) await still.press(key);
            await loops.first().evaluate(() =>
              scrollTo({ top: 0, behavior: "instant" })
            );
            await page.waitForTimeout(120);
            if (!await playing(state, count)) {
              throw new Error(`Hero loops should be ${state} at ${width}px`);
            }
          }
          await still.press("Space");
        }
        await page.emulateMedia({ reducedMotion: "reduce" });
        if (
          await loops.evaluateAll((els) =>
            els.some((el) => el.getAnimations({ subtree: true }).length > 0)
          )
        ) {
          throw new Error(
            "Reduced motion should show still hero art",
          );
        }
        await page.emulateMedia({ reducedMotion: null });
        const discover = page.getByRole("link", {
          name: "Explore apps on ATStore",
          exact: true,
        });
        if (
          !await discover.isVisible() ||
          await discover.getAttribute("href") !== "https://atstore.fyi/" ||
          await discover.getAttribute("rel") !== "noreferrer"
        ) {
          throw new Error(
            "The homepage CTA must name ATStore and link there directly",
          );
        }
        await assertMinimumTarget(page, ".app-wave-cta", 44);
        // Keep the sky on the homepage windows and off the controls.
        await page.evaluate(() => {
          const sky = document.querySelector(".hero .sky-photo img").src;
          const framed = (element, pseudo) =>
            getComputedStyle(element, pseudo).backgroundImage.includes(sky);
          for (
            const selector of [
              "#about",
              "#apps",
              "#account-hosts",
              "#sharing",
              ".join-frame",
            ]
          ) {
            const panel = document.querySelector(selector);
            const bar = panel.querySelector(".window-bar");
            if (
              !framed(panel) || bar?.children.length !== 3 ||
              bar.offsetHeight > 32
            ) {
              throw new Error(`Missing or oversized window bar on ${selector}`);
            }
          }
          const views = document.querySelector(".post-preview .view-choices");
          const audience = document.querySelector(".share-box .view-choices");
          if (
            framed(views) || framed(views, "::before") ||
            framed(audience) || framed(audience, "::before") ||
            framed(document.querySelector(".handle-field")) ||
            framed(document.querySelector(".handle-cap")) ||
            [...document.querySelectorAll(".landing .gel")].some((button) =>
              framed(button)
            ) ||
            framed(document.querySelector(".share-box")) ||
            framed(document.querySelector(".app-key .switch-strip > span"))
          ) {
            throw new Error("Unexpected sky trim on homepage controls");
          }
        });
        const preview = page.getByRole("button", {
          name: /Try a different handle/,
        });
        await assertMinimumTarget(page, ".handle-field", 44);
        await preview.press("Enter");
        const wheel = page.getByRole("dialog", { name: "Choose a handle" });
        const custom = wheel.getByRole("radio", { name: /@you\.com/ });
        const fits = await wheel.locator("label").evaluateAll((rows) =>
          rows.every((row) =>
            row.clientHeight >= 44 && row.scrollWidth <= row.clientWidth + 1
          )
        );
        if (!fits) {
          throw new Error("The handle wheel clips a choice on mobile");
        }
        await page.waitForFunction(() =>
          document.activeElement?.name === "handle-example"
        );
        // Up from the first row goes round to the last.
        await page.keyboard.press("ArrowUp");
        if (!await custom.isChecked()) {
          throw new Error("The handle wheel didn't follow the arrow keys");
        }
        await page.keyboard.press("Enter");
        await wheel.waitFor({ state: "hidden" });
        if (!/@you\.com$/.test(await preview.innerText())) {
          throw new Error(
            "The illustrative host switch didn't update the handle",
          );
        }
        // Done can land before the last scroll event or its settle timer.
        await preview.press("Enter");
        await page.waitForFunction(() =>
          document.activeElement?.name === "handle-example"
        );
        await wheel.evaluate((picker) => {
          const rows = picker.querySelector(".wheel-rows");
          rows.scrollTo({ top: 0, behavior: "instant" });
          picker.querySelector(".wheel-bar button").click();
          if (!rows.querySelector("input").checked) {
            throw new Error("Closing mid-scroll lost the selected handle");
          }
        });
        await wheel.waitFor({ state: "hidden" });
        // Check the resting states first, without the fade between cards.
        await page.emulateMedia({ reducedMotion: "reduce" });
        const feed = page.getByRole("radio", { name: "Feed", exact: true });
        await feed.focus();
        for (const view of ["album", "journal", "feed"]) {
          await page.keyboard.press("ArrowRight");
          const visible = page.locator(".post-screen > div:visible");
          if (
            await visible.count() !== 1 ||
            !await visible.locator(".shot-surf").isVisible() ||
            !await page.locator(`input[name="post-view"][value="${view}"]`)
              .isChecked() ||
            !await page.locator(`.post-${view}`).isVisible()
          ) {
            throw new Error(
              "The post did not follow keyboard navigation to " + view,
            );
          }
        }
        const groups = page.getByRole("link", {
          name: "Atmosphere Groups",
          exact: true,
        });
        if (
          !await groups.isVisible() ||
          await groups.getAttribute("href") !== "https://atmospheregroups.org/"
        ) {
          throw new Error(
            "The sharing example must link to the Groups explainer",
          );
        }
        // Only included people and apps belong inside the glass.
        const sharing = page.locator(".flow-section");
        await sharing.evaluate((card) => {
          const bounds = (selector) =>
            card.querySelector(selector).getBoundingClientRect();
          const popup = bounds(".t-omg-no");
          const title = bounds("h2");
          if (
            popup.top < bounds(".walkers").bottom ||
            (popup.left < title.right && popup.bottom > title.top + 1)
          ) {
            throw new Error("Share popup overlaps the walkers or heading");
          }
        });
        const inside = (selector) =>
          sharing.locator(selector).evaluateAll((items) =>
            items.filter((item) =>
              getComputedStyle(item).getPropertyValue("--in").trim() === "1"
            ).length
          );
        const checkRim = () =>
          sharing.locator(".space-scene").evaluate((scene) => {
            const glass = scene.querySelector(".orb-front")
              .getBoundingClientRect();
            const radius = glass.width / 2;
            for (const item of scene.querySelectorAll(".guest, .bubble-app")) {
              const box = item.getBoundingClientRect();
              const distance = Math.hypot(
                box.x + box.width / 2 - glass.x - radius,
                box.y + box.height / 2 - glass.y - radius,
              );
              const inside =
                getComputedStyle(item).getPropertyValue("--in").trim() === "1";
              const clearance = inside ? radius - distance : distance - radius;
              if (clearance < box.width / 2) {
                throw new Error(
                  `${item.className} is on the rim or on the wrong side of it`,
                );
              }
            }
          });
        for (
          const [audience, people, apps] of [
            ["public", 1, 0],
            ["club", 4, 2],
            ["self", 1, 2],
          ]
        ) {
          const choice = page.locator(`#share-${audience}`);
          await choice.check();
          const glass = await sharing.locator(".orb-front").evaluate((el) =>
            getComputedStyle(el).opacity
          );
          if (
            !await choice.isChecked() ||
            await inside(".guest") !== people ||
            await inside(".bubble-app") !== apps ||
            glass !== (audience === "public" ? "0" : "1") ||
            await page.locator(`#${audience}-note`).isVisible() !== true ||
            await page.locator(".audience-notes > :visible").count() !== 1
          ) {
            throw new Error(`Unexpected bubble for ${audience}`);
          }
          if (audience !== "public") await checkRim();
        }
        await page.locator("#share-club").check();
        const journalKey = page.getByRole("group", {
          name: "Which apps can open it?",
        }).getByRole("checkbox", { name: "Journal", exact: true });
        await journalKey.focus();
        for (const open of [true, false]) {
          await page.keyboard.press("Space");
          if (
            await journalKey.isChecked() !== open ||
            await inside(".bubble-app.journal") !== (open ? 1 : 0)
          ) {
            throw new Error("The bubble and its switches disagree");
          }
          await checkRim();
        }
        await assertMinimumTarget(page, ".app-key:has(#club-feed)", 44);
        await page.emulateMedia({ reducedMotion: null });
        // Change back while the two glass layers are opening.
        await sharing.evaluate((section) => {
          const scene = section.querySelector(".space-scene");
          section.querySelector("#share-public").click();
          const glass = [...scene.querySelectorAll(".orb")];
          if (
            !scene.querySelector(".orb-drop") || glass.length !== 2 ||
            !glass.every((layer) => layer.getAnimations().length)
          ) {
            throw new Error("Both sides of the glass should pop together");
          }
          section.querySelector("#share-club").click();
          if (
            scene.querySelector(".orb-drop") ||
            scene.classList.contains("is-popping")
          ) {
            throw new Error("Changing the audience should end the pop");
          }
        });
        // Interrupt the moving photo. It still has to settle on one card.
        for (const view of ["feed", "album", "journal", "album"]) {
          await page.locator(`input[name="post-view"][value="${view}"]`)
            .check();
        }
        await page.waitForFunction(() => {
          const cards = [...document.querySelectorAll(".post-screen > div")]
            .filter((card) => getComputedStyle(card).visibility === "visible");
          return cards.length === 1 && cards[0].matches(".post-album") &&
            !cards[0].querySelector(".shot-surf").getAnimations().length;
        });
        // Left alone, the apps take turns. Choosing one keeps it there, until
        // the section has been out of sight.
        const photoViews = page.locator(".post-preview");
        await photoViews.evaluate((el) => {
          el.style.setProperty("--turn", "200ms");
          document.activeElement.blur();
          scrollTo({ top: 0, behavior: "instant" });
        });
        await page.mouse.move(1, 1);
        await page.waitForTimeout(150);
        await photoViews.evaluate((el) =>
          el.scrollIntoView({ block: "center", behavior: "instant" })
        );
        await page.waitForFunction(() =>
          document.querySelector("#view-journal").checked &&
          document.querySelector(".post-screen").ariaLive === "off"
        );
        await page.locator("#view-feed").check();
        await page.mouse.move(1, 1);
        await page.waitForTimeout(600);
        if (
          !await page.locator("#view-feed").isChecked() ||
          await page.locator(".post-screen").getAttribute("aria-live") !==
            "polite"
        ) {
          throw new Error("Choosing an app should stop the tour");
        }
        await page.locator("#faq-spaces summary").click();
        await page.locator("#faq-spaces").getByText("Everyone you let in")
          .waitFor({ state: "visible" });
        await page.locator('#faq-spaces a[href="#faq-encryption"]').click();
        await page.locator("#faq-encryption").getByText("encrypted messenger")
          .waitFor({ state: "visible" });
        const deleting = page.locator("#faq-deleting");
        await assertMinimumTarget(page, "#faq-deleting summary", 44);
        if (await deleting.locator("p").isVisible()) {
          throw new Error("Only the first answer should start open");
        }
        await deleting.locator("summary").press("Enter");
        await deleting.locator("p").waitFor({ state: "visible" });
        const choices = page.locator(".choice-list");
        if (
          await choices.locator("details, summary, button").count() ||
          await choices.locator(".choice-card p:visible").count() !== 3
        ) {
          throw new Error(
            "All three account choices should be readable without interaction",
          );
        }
        const orbit = await page.locator(".identity-orbit img").evaluateAll(
          (icons) => icons.map((icon) => new URL(icon.src).pathname),
        );
        if (
          !orbit.includes("/atmosphere-app-icons/streamplace.svg") ||
          orbit.includes("/atmosphere-app-icons/spark.png")
        ) {
          throw new Error("Unexpected app icons in Universal identity");
        }
        await assertPageShell(page, "homepage with examples open");
      }
    }

    await page.setViewportSize({ width: 320, height: 568 });
    for (const path of ["/terms", "/privacy", "/hosts", "/hosts/claim"]) {
      await openSuccessfulPage(page, ORIGIN + path);
      await assertPageShell(page, path);
      if (path === "/hosts") {
        await assertMinimumTarget(page, "#host-search button", 44);
        await assertMinimumTarget(page, ".host-scope a:first-child", 44);
      }
      const fits = await page.locator(".paper p, .window-bar").evaluateAll(
        (items) =>
          items.every((item) => {
            const back = item.querySelector(".back");
            const title = item.querySelector("h1, h2");
            return item.scrollWidth <= item.clientWidth + 1 &&
              (!back || !title || back.getBoundingClientRect().right <=
                  title.getBoundingClientRect().left);
          }),
      );
      if (!fits) throw new Error(`Text runs outside its column on ${path}`);
    }

    await page.setViewportSize({ width: 1_440, height: 900 });
    for (const path of ["/", "/hosts"]) {
      await openSuccessfulPage(page, `${ORIGIN}${path}`);
      await assertPageShell(page, `${path} desktop`);
    }

    await openSuccessfulPage(page, ORIGIN + "/");
    // Bring all four illustrations into view together. Finishing the first
    // should hand off to a different card, without waiting through a full loop.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.mouse.move(1, 1);
    const wall = page.locator(".post-wall");
    await wall.evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" })
    );
    const active = wall.locator('[data-sticker="repeat"].is-playing');
    await active.waitFor();
    const first = await active.elementHandle();
    await first.evaluate((el) => {
      for (const animation of el.getAnimations()) animation.finish();
    });
    await page.waitForFunction(
      (el) => !el.classList.contains("is-playing"),
      first,
    );
    await active.waitFor();
    if (await active.evaluate((el, prev) => el === prev, first)) {
      throw new Error(
        "Feature illustrations should take turns before repeating",
      );
    }

    // Reflow the loaded page. A fresh mobile navigation alone doesn't
    // catch motion paths retaining the previous desktop dimensions.
    await page.emulateMedia({ reducedMotion: "reduce" });
    // The builder and the puppy stand outside their cards on purpose.
    await page.addStyleTag({
      content: ".feature-post .trinket { display: none }",
    });
    for (const width of [1440, 320, 660, 811, 1051]) {
      await page.setViewportSize({ width, height: 900 });
      for (
        const [selector, count] of [
          [".feature-post", 4],
          [".provider-card", 3],
          [".choice-card", 3],
        ]
      ) {
        const fits = await page.locator(selector).evaluateAll(
          (cards, expected) =>
            cards.length === expected &&
            cards.every((card) => {
              const art = card.querySelector(".feature-visual, .choice-art");
              return art && card.scrollWidth <= card.clientWidth + 1 &&
                art.getAnimations({ subtree: true }).length === 0;
            }),
          count,
        );
        if (!fits) {
          throw new Error(
            `Check ${selector} art at ${width}px with reduced motion`,
          );
        }
      }
    }
    await page.emulateMedia({ reducedMotion: null });
    if (await page.locator('a[href="https://atstore.fyi/"]').count() < 2) {
      throw new Error("ATStore links missing");
    }
    for (
      const path of ["/apps", "/apps/grain?state=private", "/explore/manage"]
    ) {
      const response = await page.request.get(ORIGIN + path, {
        maxRedirects: 0,
      });
      if (
        response.status() !== 302 ||
        response.headers().location !== "https://atstore.fyi/#"
      ) throw new Error("Unsafe directory redirect");
    }
    const createUrl = new URL("/signin", LOGIN_ORIGIN);
    createUrl.searchParams.set("next", "/hosts?from=e2e");
    createUrl.searchParams.set("action", "host_claim");
    createUrl.searchParams.append("capability", "host");
    createUrl.searchParams.append("capability", "media");
    createUrl.searchParams.set("mode", "create");
    await page.setViewportSize({ width: 333, height: 844 });
    await openSuccessfulPage(page, createUrl.href);
    await assertPageShell(page, "create account");
    if (
      !await page.getByRole("heading", {
        name: "Create Account",
      }).isVisible()
    ) {
      throw new Error("create-account mode did not render its canonical page");
    }
    if (
      !await page.locator('.signin-create-note a[href="https://atstore.fyi/"]')
        .isVisible()
    ) {
      throw new Error("create-account note did not link to ATStore");
    }
    if (
      !await page.getByRole("link", {
        name: "Login to an account you already have",
      }).isVisible()
    ) {
      throw new Error("create-account mode lost the way back to login");
    }
    if (await page.getByText("New account", { exact: true }).count() !== 0) {
      throw new Error("retired New account eyebrow returned");
    }

    const signInUrl = new URL(createUrl);
    signInUrl.searchParams.delete("mode");
    await openSuccessfulPage(page, signInUrl.href);
    await assertPageShell(page, "login page");
    if (
      !await page.getByRole("heading", {
        name: "Login",
        exact: true,
      }).isVisible()
    ) {
      throw new Error("universal login heading is not canonical");
    }
    await assertMinimumTarget(page, ".signin-form-submit", 44);
    // Both host filters work from the keyboard and say what's chosen.
    await openSuccessfulPage(page, `${ORIGIN}/hosts`);
    await page.evaluate(() => globalThis.samePage = true);
    await page.getByRole("link", { name: "Invite Only", exact: true }).press(
      "Enter",
    );
    await page.waitForURL(/\/hosts\?signup=invite_required$/);
    await page.locator(".host-scope [aria-current=true]", {
      hasText: "Invite Only",
    }).waitFor();
    if (
      !await page.evaluate(() =>
        globalThis.samePage &&
        document.activeElement.textContent === "Invite Only"
      )
    ) throw new Error("host filter reloaded the page or lost its place");
    await openSuccessfulPage(page, createUrl.href);
    await page.getByRole("radio", { name: "All", exact: true }).press(
      "ArrowRight",
    );
    if (
      !await page.getByRole("radio", { name: "Open", exact: true }).isChecked()
    ) throw new Error("sign-up filter did not follow the keyboard");
  } finally {
    await page.close();
  }
}

// This browser has no directory of hosts, so give the page a few.
async function smokeHostListSearch(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    const row = (name, description) => {
      const domain = `${name.toLowerCase()}.example`;
      const text = JSON.stringify({ name, domains: [domain], description });
      return `<li class="host-row" data-search='${text}'>
        <h3><a href="/hosts/${domain}">${name}</a></h3></li>`;
    };
    const asked = [];
    await page.route(/\/hosts(?:\?|$)/, async (route) => {
      asked.push(new URL(route.request().url()).search);
      const response = await route.fetch();
      const body = (await response.text()).replace(
        /<div class="empty".*?<\/div>/s,
        `<ul class="host-list">${row("Alder", "For music")}${
          row("Birch", "For art")
        }${row("Cedar", "For music and art")}</ul>`,
      );
      await route.fulfill({ response, body });
    });
    const hosts = page.locator(".host-list h3");
    const expectHosts = async (label, ...names) => {
      const shown = await hosts.allTextContents();
      if (shown.join() !== names.join()) {
        throw new Error(`${label} showed ${shown.join(", ") || "no hosts"}`);
      }
    };
    const filters = page.locator(".host-scope");

    await openSuccessfulPage(page, `${ORIGIN}/hosts`);
    await page.waitForLoadState("networkidle");
    await expectHosts("the host list", "Alder", "Birch", "Cedar");
    if (await filters.locator("[aria-current]").count() !== 1) {
      throw new Error("more than one host filter looks chosen");
    }

    const box = page.getByRole("searchbox", { name: "Search account hosts" });
    await box.tap();
    await box.pressSequentially("art");
    await page.getByRole("heading", { name: "2 hosts match “art”" }).waitFor();
    await expectHosts("typing", "Birch", "Cedar");
    if (asked.join() !== ",?page=999") {
      throw new Error(`typing asked for ${asked.join(", ")}`);
    }
    if (await filters.isVisible()) {
      throw new Error("the filters stay in the way while typing on a phone");
    }

    await box.press("Enter");
    await filters.waitFor();
    await page.waitForURL(`${ORIGIN}/hosts?q=art`);
    await page.goBack();
    await hosts.nth(2).waitFor();
    await expectHosts("going back", "Alder", "Birch", "Cedar");
    if (page.url() !== `${ORIGIN}/hosts` || await box.inputValue() !== "") {
      throw new Error("going back once did not undo the whole search");
    }
    console.log(
      "[e2e:login] ok searching hosts on a phone: every letter, one request, room for the list, one step back",
    );
  } finally {
    await context.close();
  }
}

async function smokeDocsAccessibility(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  try {
    for (const width of [320, 640, 641, 700, 760, 761, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (
        const path of ["/docs", "/docs/atmosphere-login", "/docs/reference"]
      ) {
        console.log(`[e2e:login] checking docs ${path} at ${width}px`);
        await openSuccessfulPage(page, `${ORIGIN}${path}`);
        await assertPageShell(page, `${path} ${width}px`);
        await assertMinimumTarget(page, ".docs-toc-summary", 44);
        for (const tool of ["button", "a:first-of-type", "a:last-of-type"]) {
          await assertMinimumTarget(page, `.docs-tools > ${tool}`, 44);
        }
        await assertMinimumTarget(page, ".nav-logo", 44);
        if (width <= 760) {
          const compactNavigation = await page.locator(".docs-sidebar")
            .evaluate((sidebar) => {
              const nav = sidebar.querySelector(".docs-nav");
              const links = [...nav.querySelectorAll("a")];
              const first = links[0].getBoundingClientRect();
              return getComputedStyle(nav).display === "flex" &&
                sidebar.getBoundingClientRect().height < 120 &&
                links.every((link) => {
                  const box = link.getBoundingClientRect();
                  return box.height >= 43.5 && box.height < 60 &&
                    Math.abs(box.top - first.top) < 1;
                });
            });
          if (!compactNavigation) {
            throw new Error(`docs navigation stretched at ${width}px`);
          }
        }
        const undersizedActions = await page.locator(".docs-hero-actions .gel")
          .evaluateAll((nodes) =>
            nodes.some((node) => {
              const box = node.getBoundingClientRect();
              return box.height < 43.5 || box.width < 43.5;
            })
          );
        if (undersizedActions) throw new Error("docs hero action is too small");
        if (await page.locator(".docs-table-wrap").count()) {
          const table = page.locator(".docs-table-wrap").first();
          await table.press("ArrowRight");
          await page.waitForFunction(() => {
            const table = document.querySelector(".docs-table-wrap");
            return document.activeElement === table &&
              (table.scrollWidth <= table.clientWidth || table.scrollLeft > 0);
          });
        }
        if (await page.locator(".docs-code pre").count()) {
          const code = page.locator(".docs-code pre").first();
          const copyTargets = await page.locator("[data-docs-copy]")
            .evaluateAll(
              (buttons) =>
                buttons.every((button) => {
                  const box = button.getBoundingClientRect();
                  return box.width >= 44 && box.height >= 44;
                }),
            );
          if (!copyTargets) {
            throw new Error("code-copy targets are smaller than 44px");
          }
          if (!await code.getAttribute("aria-label")) {
            throw new Error("scrolling code example has no accessible name");
          }
          await code.press("ArrowRight");
          await page.waitForFunction(() => {
            const code = document.querySelector(".docs-code pre");
            return document.activeElement === code &&
              (code.scrollWidth <= code.clientWidth || code.scrollLeft > 0);
          }).catch(async (error) => {
            const metrics = await code.evaluate((node) => ({
              focused: document.activeElement === node,
              scrollWidth: node.scrollWidth,
              clientWidth: node.clientWidth,
              scrollLeft: node.scrollLeft,
              boxWidth: node.getBoundingClientRect().width,
            }));
            throw new Error(
              `code scrolling failed at ${path} ${width}px: ${
                JSON.stringify(metrics)
              }`,
              { cause: error },
            );
          });
        }
      }
    }
    await page.setViewportSize({ width: 1440, height: 700 });
    await openSuccessfulPage(page, `${ORIGIN}/docs/reference`);
    await page.waitForFunction(() => {
      const sidebar = document.querySelector(".docs-sidebar");
      const active = sidebar.querySelector("a[aria-current=page]")
        .getBoundingClientRect();
      const box = sidebar.getBoundingClientRect();
      return active.top >= Math.max(0, box.top - 1) &&
        active.bottom <= Math.min(innerHeight, box.bottom + 1);
    });
    // "Copy Page" is for pasting into a coding agent, so it must be the page's
    // Markdown, and say when it's done.
    await page.context().grantPermissions(
      ["clipboard-read", "clipboard-write"],
      {
        origin: ORIGIN,
      },
    );
    const copy = page.getByRole("button", { name: "Copy Page" });
    await copy.click();
    await page.getByRole("button", { name: "Copied" }).waitFor();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    const markdown = await page.evaluate(() =>
      fetch("/docs/reference.md").then((response) => response.text())
    );
    if (!copied.startsWith("# ") || copied !== markdown) {
      throw new Error("Copy Page did not copy the page as Markdown");
    }
    await copy.waitFor();
    console.log(
      "[e2e:login] ok docs reflow, touch targets, active sidebar, keyboard code scrolling and copying a page",
    );
  } finally {
    await page.close();
  }
}

async function smokeActionHoverColors(browser) {
  const page = await browser.newPage();
  try {
    await page.setContent(`
      <link rel="stylesheet" href="${ORIGIN}/styles.css">
      <link rel="stylesheet" href="${ORIGIN}/assets/kit.css">
      <link rel="stylesheet" href="${ORIGIN}/assets/screens.css">
      <main style="padding:24px;background:#e8f0fe">
        ${
      ["", "gel-green", "gel-red", "gel-slate", "gel-silver"].map((color) =>
        `<a class="gel ${color}" href="#">Action</a>`
      ).join("")
    }
        <p><a id="plain-link" href="#">Plain link</a></p>
      </main>
    `);
    const link = page.locator("#plain-link");
    await link.hover();
    await link.evaluate((node) =>
      Promise.all(node.getAnimations().map((animation) => animation.finished))
    );
    const linkColor = await link.evaluate((node) =>
      getComputedStyle(node).color
    );
    if (linkColor !== "rgb(15, 45, 82)") {
      throw new Error(`plain link hover foreground is ${linkColor}`);
    }
    for (const button of await page.locator(".gel").all()) {
      for (const state of ["normal", "hover"]) {
        if (state === "hover") await button.hover();
        else await page.mouse.move(0, 0);
        // The gloss is lightest at the very top, above the words. Measure the
        // two colors that meet behind them, and the one below.
        const contrast = await button.evaluate((node) => {
          const luminance = (color) => {
            const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number)
              .map((value) => value / 255)
              .map((value) =>
                value <= 0.04045
                  ? value / 12.92
                  : ((value + 0.055) / 1.055) ** 2.4
              );
            return channels[0] * 0.2126 + channels[1] * 0.7152 +
              channels[2] * 0.0722;
          };
          const style = getComputedStyle(node);
          const text = luminance(style.color);
          return Math.min(
            ...style.backgroundImage.match(/rgba?\([^)]+\)/g).slice(1)
              .map(luminance).map((back) =>
                (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05)
              ),
          );
        });
        if (contrast < 4.5) {
          throw new Error(
            `${await button.getAttribute("class")} ${state} contrast is ${
              contrast.toFixed(2)
            }`,
          );
        }
      }
    }
    console.log("[e2e:login] ok button and link colors stay readable");
  } finally {
    await page.close();
  }
}

async function smokeEarlyAvatarFailure(browser) {
  const page = await browser.newPage();
  let releaseScripts;
  const scriptsReady = new Promise((resolve) => releaseScripts = resolve);
  try {
    await page.goto(`${ORIGIN}/dev/login-picker?current=local-picker.test`);
    await page.route(
      "**/api/me/avatar*",
      (route) => route.fulfill({ status: 404, body: "No avatar" }),
    );
    await page.route(/\.js(?:\?|$)/, async (route) => {
      await scriptsReady;
      await route.continue();
    });
    await page.goto(`${ORIGIN}/docs`, { waitUntil: "commit" });
    await page.waitForFunction(() => {
      const image = document.querySelector(".nav-me-picture img");
      return image?.complete && image.naturalWidth === 0;
    });
    releaseScripts();
    await page.locator(".nav-me-picture img").waitFor({
      state: "hidden",
    });
    await page.locator(".nav-me-picture > b").waitFor({
      state: "visible",
    });
    console.log("[e2e:login] ok a picture that fails early leaves an initial");
  } finally {
    releaseScripts();
    await page.close();
  }
}

async function openSuccessfulPage(page, url) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  if (!response || response.status() >= 400) {
    throw new Error(`${url} returned HTTP ${response?.status() ?? "unknown"}`);
  }
  await page.waitForTimeout(75);
}

async function assertPageShell(page, label) {
  const shell = await page.evaluate(() => {
    const main = document.querySelector("#main-content");
    return {
      mainCount: document.querySelectorAll("#main-content").length,
      mainTag: main?.tagName ?? null,
      framedSegments: [...document.querySelectorAll(".segments")].some(
        (group) => {
          const style = getComputedStyle(group);
          return parseFloat(style.borderTopWidth) > 1 ||
            style.backgroundImage.includes("url(");
        },
      ),
      overflow: document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    };
  });
  if (shell.mainCount !== 1 || shell.mainTag !== "MAIN") {
    throw new Error(
      `${label} must expose exactly one #main-content MAIN landmark`,
    );
  }
  if (shell.overflow > 1) {
    throw new Error(`${label} overflows horizontally by ${shell.overflow}px`);
  }
  if (shell.framedSegments) {
    throw new Error(`${label} has a window frame on a segmented control`);
  }
}

async function assertMinimumTarget(page, selector, minimumPixels) {
  const box = await page.locator(selector).boundingBox();
  if (!box || box.height < minimumPixels || box.width < minimumPixels) {
    throw new Error(
      `${selector} must be at least ${minimumPixels}px in both dimensions`,
    );
  }
}

async function waitForServer(server) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < SERVER_READY_TIMEOUT_MS) {
    if (server.exitCode !== null) {
      throw new Error(
        `dev server exited before E2E (code ${server.exitCode})`,
      );
    }
    try {
      const response = await fetch(`${ORIGIN}/api/health`, {
        signal: AbortSignal.timeout(1_000),
        redirect: "manual",
      });
      // The E2E intentionally serves the picker and example app on one origin.
      // Login-domain middleware therefore redirects ordinary health routes;
      // any non-error HTTP response still proves the Fresh server is ready.
      if (response.status < 500) return;
    } catch {
      // Still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("timed out waiting for the local Atmosphere server");
}

await main();
