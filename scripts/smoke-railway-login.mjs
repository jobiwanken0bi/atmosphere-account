// Exercise both public HTTPS origins without signing into an external account.
import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import { chromium } from "playwright";

const { values } = parseArgs({
  options: {
    "site-origin": { type: "string" },
    "login-origin": { type: "string" },
  },
});

function rehearsalOrigin(value) {
  const url = new URL(value);
  assert(
    url.protocol === "https:" && url.hostname.endsWith(".up.railway.app") &&
      url.origin === value,
    "Provide an explicit Railway rehearsal origin",
  );
  return url.origin;
}

const site = rehearsalOrigin(values["site-origin"]);
const login = rehearsalOrigin(values["login-origin"]);
assert.notEqual(site, login);
const example = site + "/examples/atmosphere-login";
const browser = await chromium.launch({ channel: "chromium", headless: true });
try {
  await checkPicker(390, 844, false);
  await checkPicker(1366, 850, true);
} finally {
  await browser.close();
}

async function checkPicker(width, height, popup) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  try {
    const errors = [];
    const scripts = new Set();
    context.on(
      "page",
      (page) => page.on("pageerror", (error) => errors.push(error.name)),
    );
    context.on("response", (response) => {
      const url = new URL(response.url());
      const type = response.request().resourceType();
      if (!["script", "stylesheet", "document"].includes(type)) return;
      if (url.protocol !== "https:" || response.status() >= 400) {
        errors.push(`${url.pathname} ${response.status()}`);
      }
      if (type === "script" && response.status() === 200) {
        scripts.add(url.origin + url.pathname);
      }
    });
    const page = await context.newPage();
    await page.goto(example + "/app", { waitUntil: "domcontentloaded" });
    const button = page.locator(
      popup
        ? 'button[data-atmosphere-login][data-mode="popup"]'
        : "button[data-atmosphere-login]:not([data-mode])",
    );
    await button.waitFor({ state: "visible" });
    assert(
      scripts.has(site + "/atmosphere-login.js"),
      "The example SDK must load under the site CSP",
    );
    const callback = example + "/callback" + (popup ? "?mode=popup" : "");
    const state = await button.getAttribute("data-state");
    assert(state && state.length > 10);
    assert.equal(
      await button.getAttribute("data-client-id"),
      example + "/client-metadata.json",
    );
    assert.equal(await button.getAttribute("data-return-uri"), callback);
    const opened = popup ? page.waitForEvent("popup") : Promise.resolve(page);
    await button.click();
    const picker = await opened;
    await picker.waitForURL(
      (url) => url.origin === login && url.pathname === "/login/select",
      { waitUntil: "domcontentloaded" },
    );
    const url = new URL(picker.url());
    assert(
      url.searchParams.get("state") === state,
      "Picker state did not match",
    );
    assert.equal(url.searchParams.get("return_uri"), callback);
    const cancel = picker.locator(".login-picker-cancel");
    await cancel.waitFor({ state: "visible" });
    await picker.locator(".login-picker-app-mark").first().waitFor();
    const back = new URL(await cancel.getAttribute("href"));
    assert.equal(back.origin, site);
    assert.equal(back.pathname, "/examples/atmosphere-login/callback");
    assert.equal(back.searchParams.get("error"), "access_denied");
    assert(
      back.searchParams.get("state") === state,
      "Cancel state did not match",
    );
    const input = picker.locator("input[name=handle]").first();
    if (!await input.isVisible()) {
      await picker.locator("details.signin-account-entry summary").first()
        .click();
    }
    await input.waitFor({ state: "visible" });
    await input.focus();
    assert(
      await picker.evaluate(() =>
        document.documentElement.scrollWidth <= innerWidth + 1
      ),
    );
    assert(scripts.has(login + "/submit-once.js"));
    const returned = context.waitForEvent(
      "response",
      (r) => r.url().startsWith(example + "/callback?"),
    );
    await cancel.click();
    const response = await returned;
    assert.equal(response.status(), 200);
    await response.finished();
    assert.deepEqual(errors, []);
    console.log(
      `[login] ${width}px ${
        popup ? "popup" : "redirect"
      } passed picker, state and cancellation`,
    );
  } finally {
    await context.close();
  }
}
