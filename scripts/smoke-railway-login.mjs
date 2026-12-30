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
    url.protocol === "https:" &&
      (url.hostname.endsWith(".up.railway.app") ||
        url.hostname === "staging.atmosphereaccount.com") &&
      url.origin === value,
    "Provide an explicit rehearsal origin",
  );
  return url.origin;
}

const site = rehearsalOrigin(values["site-origin"]);
const login = rehearsalOrigin(values["login-origin"]);
assert.notEqual(site, login);
const example = site + "/examples/atmosphere-login";
const browser = await chromium.launch({ channel: "chromium", headless: true });
try {
  await checkPicker(390, 844);
  await checkPicker(1366, 850);
} finally {
  await browser.close();
}

async function checkPicker(width, height) {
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
    // The button works before its script arrives, so wait for that too.
    await page.goto(example + "/app", { waitUntil: "load" });
    const button = page.locator(
      'a[data-atmosphere-login][href="/examples/atmosphere-login/start"]',
    );
    await button.waitFor({ state: "visible" });
    assert(
      scripts.has(site + "/atmosphere-login.js"),
      "The example SDK must load under the site CSP",
    );
    const callback = example + "/callback";
    await button.click();
    await page.waitForURL(
      (url) => url.origin === login && url.pathname === "/login/select",
      { waitUntil: "domcontentloaded" },
    );
    const asked = new URL(page.url()).searchParams;
    const state = asked.get("state");
    assert(state && state.length > 10, "The app must send a one-time state");
    assert.equal(asked.get("client_id"), example + "/client-metadata.json");
    assert.equal(asked.get("return_uri"), callback);
    const cancel = page.getByRole("link", { name: "Cancel", exact: true });
    await cancel.waitFor({ state: "visible" });
    await page.getByRole("heading", { level: 1 }).waitFor();
    const back = new URL(await cancel.getAttribute("href"));
    assert.equal(back.origin, site);
    assert.equal(back.pathname, "/examples/atmosphere-login/callback");
    assert.equal(back.searchParams.get("error"), "access_denied");
    assert(
      back.searchParams.get("state") === state,
      "Cancel state did not match",
    );
    const input = page.getByRole("combobox", { name: "Handle" });
    await input.waitFor({ state: "visible" });
    await input.focus();
    assert(
      await page.evaluate(() =>
        document.documentElement.scrollWidth <= innerWidth + 1
      ),
    );
    assert(scripts.has(login + "/assets/login.js"));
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
      `[login] ${width}px passed picker, state and cancellation`,
    );
  } finally {
    await context.close();
  }
}
