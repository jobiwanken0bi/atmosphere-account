// The screens apps send people to, in a real browser. Everything that would
// leave this computer is answered here instead.
import assert from "node:assert/strict";

const did = "did:plc:aaaaaaaaaaaaaaaaaaaaaaaa";
const suggestions = [
  {
    did,
    handle: "preview-picker.test",
    displayName: "Preview account",
    avatarUrl: "https://cdn.bsky.app/img/avatar/plain/did:plc:a/one",
  },
  { did: "did:plc:bbb", handle: "preview-other.test", displayName: null },
];

/** `page` is on the picker, with four saved accounts. */
export async function smokeLoginScreens(browser, page, origins) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const picker = page.url();
  await smokeWeight(page);
  await smokeSavedAccounts(browser, page);
  await smokeHandle(page, picker);
  await smokeProblems(page, picker);
  await smokeOldLinks(page, picker);
  await smokeManage(page, picker);
  await smokeHostSearch(page, origins);
  await smokeCreateButton(page, origins);
  await smokeWithoutScript(browser, origins);
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto(picker);
  assert.deepEqual(errors, []);
  console.log(
    "[e2e:login] ok login screens: weight, saved accounts, typing a handle, waiting, problems, managing, host search, an app's Create an Account button and no script",
  );
}

// Every app's login waits for this page, so it asks for one script and that's
// all. Pictures come after.
async function smokeWeight(page) {
  await page.reload({ waitUntil: "load" });
  const loaded = await page.evaluate(() =>
    performance.getEntriesByType("resource")
      .filter(({ initiatorType }) => initiatorType !== "img")
      .map(({ name }) => new URL(name).pathname)
      .filter((path) => path !== "/favicon.ico")
  );
  assert.deepEqual(loaded, ["/assets/login.js"]);
}

async function assertFits(page, label) {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const { over, small, cut } = await page.evaluate(() => {
      const shown = (selector) =>
        [...document.querySelectorAll(selector)]
          .filter((node) => node.checkVisibility());
      return {
        over: document.documentElement.scrollWidth - innerWidth,
        small: shown("a.row, summary, a.main, button.main, .field input")
          .filter((node) => node.getBoundingClientRect().height < 44)
          .map((node) => node.textContent || node.id),
        cut: shown(".who strong")
          .filter((node) => node.scrollWidth > node.clientWidth + 1)
          .map((node) => node.textContent),
      };
    });
    assert(over <= 1, `${label} scrolls sideways at ${width}px`);
    assert.deepEqual(small, [], `${label} has small targets at ${width}px`);
    assert.deepEqual(cut, [], `${label} cuts names off at ${width}px`);
  }
}

/** The top is centered if it shows the journey. Everything else to read starts
 * from one line, the mark in the bar included. */
async function assertLinedUp(page, label) {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const edges = await page.evaluate(() =>
      [...document.querySelectorAll(
        ".bar svg, .head:not(.journey) > *, h2, section > .to, .list, .field, .ask > .main, .hint, .after, .fine, .body > .main",
      )]
        .filter((node) => node.checkVisibility() && !node.closest(".entry"))
        .map((node) => [
          node.className?.baseVal ?? (node.className || node.localName),
          Math.round(node.getBoundingClientRect().left),
        ])
    );
    const middle = await page.evaluate(() => {
      const center = (node) => {
        const { left, width } = node.getBoundingClientRect();
        return left + width / 2;
      };
      const card = document.querySelector(".card");
      const here = document.querySelector(".journey .here");
      const title = document.querySelector("h1");
      return {
        off: here ? Math.abs(center(here) - center(card)) : 0,
        align: getComputedStyle(title).textAlign,
        journey: Boolean(here),
      };
    });
    assert(middle.off <= 1, `${label} isn't in the middle at ${width}px`);
    assert.equal(middle.align, middle.journey ? "center" : "start");
    const [, first] = edges[0];
    assert(edges.length > 2, `${label} has nothing to line up`);
    assert.deepEqual(
      edges.filter(([, left]) => Math.abs(left - first) > 1),
      [],
      `${label} has a ragged edge at ${width}px, away from ${first}`,
    );
  }
}

async function smokeSavedAccounts(browser, page) {
  await page.getByRole("heading", { level: 1, name: "Choose an Account" })
    .waitFor();
  const row = (handle) => page.locator("a.row").filter({ hasText: handle });
  assert(await row("alice.bsky.social").getByText("Bluesky").isVisible());
  // The host's logo sits on the corner of the picture. One we don't know goes
  // by its address, without a logo.
  await page.waitForFunction(() =>
    document.querySelector(".badge")?.naturalWidth > 0
  );
  assert.equal(await row("alice.bsky.social").locator(".badge").count(), 1);
  assert.equal(await row("local-picker.test").locator(".badge").count(), 0);
  assert.equal(
    await row("local-picker.test").locator("[data-busy-label]").innerText(),
    "local-picker.test",
  );
  assert(!(await page.content()).includes("https://bsky.social"));
  await assertFits(page, "the picker");
  await assertLinedUp(page, "the picker");
  // What this page is, for anyone who wonders, without leaving it.
  const how = page.locator(".how > summary");
  await how.focus();
  await page.keyboard.press("Enter");
  await page.getByText("Your host checks it’s you.").waitFor();
  await assertFits(page, "how this works");
  const film = page.getByRole("link", { name: /^Watch How Login Works/ });
  const site = await browser.newPage();
  await site.goto(await film.getAttribute("href"));
  await site.locator("dialog.film-theatre[open]").waitFor();
  await site.close();
  await how.press("Enter");
  // Going somewhere holds everything else still, until they come back.
  await page.route(
    "**/login/select?selection=*",
    (route) => route.fulfill({ status: 204 }),
  );
  await row("alice.bsky.social").click();
  const returning = row("alice.bsky.social").getByRole("status");
  assert.match(await returning.textContent(), /^Returning to .+…$/);
  await comeBack(page);
  assert(await row("alice.bsky.social").getByText("Bluesky").isVisible());
  assert.equal(await page.locator("[aria-busy]").count(), 0);
  await page.unroute("**/login/select?selection=*");
}

function comeBack(page) {
  return page.evaluate(() =>
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }))
  );
}

async function smokeHandle(page, picker) {
  const lookups = [];
  let hold = Promise.resolve();
  await page.route("**/api/identity/preview?*", async (route) => {
    const { searchParams } = new URL(route.request().url());
    const handle = searchParams.get("handle");
    const exact = searchParams.get("resolve") === "login";
    lookups.push(exact ? `${handle} at its host` : handle);
    if (exact) await hold;
    if (handle.startsWith("slow")) await page.waitForTimeout(300);
    const loginHost = handle === "preview-other.test"
      ? { address: "pds.other.test" }
      : {
        address: "eurosky.social",
        name: "Eurosky",
        picture: "/atmosphere-app-icons/eurosky.png",
      };
    // Asking after one person says where they log in, not what they look like.
    const known = suggestions.find((one) => one.handle === handle);
    const matches = exact
      ? [{ did: known?.did, handle, loginHost }]
      : suggestions;
    await route.fulfill({ json: { found: true, matches } }).catch(() => {});
  });
  await page.route(
    "https://cdn.bsky.app/**",
    (route) =>
      route.fulfill({ path: "static/atmosphere-app-icons/bluesky.jpg" }),
  );
  const summary = page.locator(".list summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  const input = page.getByRole("combobox", { name: "Handle" });
  const list = page.getByRole("listbox", { name: "Matching accounts" });
  const hint = page.locator("#handle-hint");
  await page.waitForFunction(() => document.activeElement?.id === "handle");
  await assertFits(page, "typing a handle");

  // The keyboard moves through the list without leaving the box.
  await input.pressSequentially("preview", { delay: 20 });
  await list.waitFor();
  assert.deepEqual(lookups, ["preview"], "asked before they stopped typing");
  assert.equal(await list.locator(".face").count(), suggestions.length);
  // The box has the whole width, for long handles, with the list and then
  // Continue under it.
  const button = page.locator("[data-handle-form] button");
  const box = await page.locator(".ask .field").boundingBox();
  for (const under of [await button.boundingBox(), await list.boundingBox()]) {
    assert(under.y >= box.y + box.height, "something covers the box");
    assert(Math.abs(under.x - box.x) <= 1);
    assert(Math.abs(under.width - box.width) <= 1);
  }
  assert.equal(await input.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("ArrowUp");
  assert.equal(await input.getAttribute("aria-activedescendant"), "handle-1");
  await page.keyboard.press("ArrowDown");
  await list.getByRole("option", { name: /Preview account/, selected: true })
    .waitFor();
  assert.equal(new URL(page.url()).href, picker);
  await page.keyboard.press("Enter");
  assert.equal(await input.inputValue(), "preview-picker.test");
  await hint.getByText("Eurosky").waitFor();
  assert.equal(lookups.at(-1), "preview-picker.test at its host");
  assert.equal(
    await hint.innerText(),
    "Next, log in at Eurosky. We never see your password.",
  );
  // Their picture, and the host's, take the places kept for them.
  const face = page.locator(".field > .face");
  const ahead = page.locator("[data-host-picture] img");
  assert.equal(await face.locator("img").count(), 1, "their picture is gone");
  assert.match(await ahead.getAttribute("src"), /eurosky/);
  const logo = hint.locator("img");
  await page.waitForFunction(() =>
    document.querySelector("#handle-hint img")?.naturalWidth > 0
  );
  assert.equal(await logo.getAttribute("alt"), "");
  assert(await list.isHidden());

  // Changing it forgets the host, and Escape only puts the list away.
  await input.press("Backspace");
  await hint.getByText("your host").waitFor();
  assert.equal(await logo.count(), 0);
  assert.equal(await face.count(), 0);
  assert.equal(await ahead.count(), 0);
  await list.waitFor();
  await page.keyboard.press("Escape");
  assert(await list.isHidden());
  assert.equal(await input.inputValue(), "preview-picker.tes");

  // Clicking one works too.
  await input.fill("preview");
  await list.getByRole("option").first().click();
  assert.equal(await input.inputValue(), "preview-picker.test");

  // Typing all of one puts the list away, so Continue is there to press. A
  // long one can be read from end to end, even on a phone.
  await input.fill("preview");
  await list.waitFor();
  await input.fill("preview-other.test");
  await hint.getByText("pds.other.test").waitFor();
  assert(await list.isHidden());
  assert.equal(await face.innerText(), "P");
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: 375, height });
  await input.fill("sophie.wanderlust.bsky.social");
  assert(
    await input.evaluate((node) => node.scrollWidth <= node.clientWidth),
    "a long handle is cut off",
  );
  await page.setViewportSize({ width, height });

  // The button doesn't move when a name arrives. A host we don't know goes by
  // its address.
  await input.fill("preview");
  const before = await button.boundingBox();
  await list.getByRole("option").last().click();
  await hint.getByText("pds.other.test").waitFor();
  assert.equal(await logo.count(), 0);
  assert.deepEqual(await button.boundingBox(), before);

  // A slow answer doesn't open a list nobody's waiting for.
  await input.fill("slow");
  await page.waitForRequest(/handle=slow/);
  await page.getByRole("heading", { level: 1 }).click();
  await page.waitForTimeout(450);
  assert(await list.isHidden());

  // Continue never waits for a lookup, and only goes once.
  let release;
  hold = new Promise((resolve) => release = resolve);
  await input.fill("preview");
  await list.getByRole("option").first().click();
  const going = [];
  await page.route("**/oauth/login?*", (route) => {
    going.push(new URL(route.request().url()));
    return route.fulfill({ status: 204 });
  });
  await input.press("Enter");
  await button.getByText("Opening your host…").waitFor();
  assert.equal(await button.getAttribute("aria-busy"), "true");
  await input.press("Enter");
  release();
  await page.waitForTimeout(100);
  assert.equal(going.length, 1);
  const asked = going[0].searchParams;
  assert.equal(asked.get("handle"), "preview-picker.test");
  assert.equal(asked.get("continuation"), "login_selection");
  assert.equal(asked.get("choose"), "another");
  assert.deepEqual(asked.getAll("capability"), ["identity"]);
  const next = new URL(asked.get("next"), picker).searchParams;
  for (const key of ["client_id", "return_uri", "state", "scope"]) {
    assert.equal(next.get(key), new URL(picker).searchParams.get(key));
  }
  await comeBack(page);
  assert(await button.getByText("Continue").isVisible());
  assert.equal(await button.getAttribute("aria-busy"), null);

  // Once the host is known, the button says so too, and keeps its size.
  await input.fill("preview");
  await list.getByRole("option").first().click();
  await hint.getByText("Eurosky").waitFor();
  const still = await button.boundingBox();
  await button.click();
  await button.getByText("Opening Eurosky…").waitFor();
  assert.equal(await button.locator("img").count(), 1);
  assert.deepEqual(await button.boundingBox(), still);
  await comeBack(page);
  assert.equal(await button.locator("img").count(), 0);
  await page.unroute("**/oauth/login?*");
  await page.unroute("**/api/identity/preview?*");
  await page.unroute("https://cdn.bsky.app/**");
}

async function smokeProblems(page, picker) {
  await page.goto(
    `${picker}&login_error=handle_not_found&handle=alcie.example`,
  );
  const input = page.getByRole("combobox", { name: "Handle" });
  await input.waitFor({ state: "visible" });
  assert.equal(await input.inputValue(), "alcie.example");
  assert.equal(await input.getAttribute("aria-invalid"), "true");
  const alert = page.getByRole("alert");
  assert.match(await alert.textContent(), /couldn’t find that handle/);
  assert(await input.evaluate((node) => node === document.activeElement));
  await input.press("Backspace");
  assert.equal(await alert.count(), 0);
  assert.equal(await input.getAttribute("aria-invalid"), null);

  await page.goto(`${picker}&login_error=authorization_cancelled`);
  assert.match(
    await page.getByRole("status").first().textContent(),
    /Nothing was shared/,
  );

  // Pictures that won't load leave the letter under them.
  await page.route("**/*.png", (route) => route.fulfill({ status: 404 }));
  await page.route("**/avatar**", (route) => route.fulfill({ status: 404 }));
  await page.reload();
  await page.waitForFunction(() => !document.querySelector(".face img"));
  await page.unroute("**/*.png");
  await page.unroute("**/avatar**");
}

// Links from before this page took handles itself.
async function smokeOldLinks(page, picker) {
  const { origin, pathname, search } = new URL(picker);
  const old = new URL("/signin", origin);
  old.search = new URLSearchParams({
    next: pathname + search,
    continuation: "login_selection",
    action: "account",
    capability: "identity",
    choose: "another",
  });
  await page.goto(old.href);
  assert.equal(new URL(page.url()).pathname, "/login/select");
  await page.getByRole("combobox", { name: "Handle" }).waitFor();
}

async function smokeManage(page, picker) {
  await page.goto(picker);
  const before = await page.locator("a.row").count();
  await page.getByRole("link", { name: "Edit Saved Accounts" }).click();
  await page.getByRole("heading", { level: 1, name: "Saved Accounts" })
    .waitFor();
  await assertFits(page, "saved accounts");
  await assertLinedUp(page, "saved accounts");
  // What belongs to the hosts is kept apart, and opens beside this login.
  await page.getByRole("heading", { level: 2, name: "At Your Hosts" })
    .waitFor();
  const atHost = page.getByRole("link", {
    name: "Eurosky Manage at eurosky.social (opens in a new tab)",
  });
  assert.equal(
    await atHost.getAttribute("href"),
    "https://eurosky.social/account",
  );
  const remove = page.getByRole("button", {
    name: "Remove you.eurosky.social from this browser",
  });
  await remove.click();
  await remove.waitFor({ state: "detached" });
  assert.equal(await atHost.count(), 0);
  await page.getByRole("link", { name: "Done" }).click();
  await page.getByRole("heading", { level: 1, name: "Choose an Account" })
    .waitFor();
  assert.equal(await page.locator("a.row").count(), before - 1);
  for (const key of ["client_id", "return_uri", "state"]) {
    assert.equal(
      new URL(page.url()).searchParams.get(key),
      new URL(picker).searchParams.get(key),
    );
  }
}

/** An app's button for people who are new opens on the hosts. They can still
 * say they have an account, and the app's request comes along. */
async function smokeCreateButton(page, { ORIGIN }) {
  await page.goto(`${ORIGIN}/examples/atmosphere-login/app`);
  await page.getByRole("link", { name: "Create an Account", exact: true })
    .click();
  await page.getByRole("heading", { level: 1, name: "Create an Account" })
    .waitFor();
  const asked = new URL(
    new URL(page.url()).searchParams.get("next"),
    ORIGIN,
  ).searchParams;
  await assertFits(page, "an app's Create an Account");
  await page.getByRole("link", { name: "Log In", exact: true }).click();
  await page.getByRole("combobox", { name: "Handle" }).waitFor();
  const now = new URL(page.url()).searchParams;
  assert.equal(now.get("signup"), "host");
  for (const key of ["client_id", "return_uri", "state", "signup"]) {
    assert(asked.get(key), `the button lost ${key}`);
    assert.equal(now.get(key), asked.get(key), key);
  }
  // Asked for once, so Back and Log In don't end up here again.
  assert.equal(now.get("prompt"), null);
}

// This browser has no directory of hosts, so stand in for one. The names here
// are the ones HostChooser.tsx gives the script.
async function smokeHostSearch(page, { ORIGIN }) {
  const row = (host, words) =>
    `<a class="row" href="#" data-host-row="${host}" data-words="${words}">${host}</a>`;
  await page.route("**/host-search-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><body><div data-hosts="/api/login/account-hosts?">
        <div data-hosts-search hidden><input aria-label="Search Hosts"></div>
        <div data-hosts-list>${row("one.example", "one canada")}
          <div><details><summary>Show 1 More</summary>${
        row("two.example", "two music")
      }</details></div></div>
        <h2 data-hosts-heading>Invite Only</h2>
        <div data-hosts-list>${row("three.example", "three books")}</div>
        <p data-hosts-none hidden>No hosts match.</p></div>
        <script type="module" src="${ORIGIN}/assets/login.js"></script>`,
    }));
  await page.route("**/api/login/account-hosts?*", (route) => {
    const forgiving = route.request().url().includes("bokks");
    return route.fulfill({
      json: { hosts: forgiving ? [{ host: "three.example" }] : [] },
    });
  });
  await page.goto(`${ORIGIN}/host-search-fixture`);
  const search = page.getByRole("textbox", { name: "Search Hosts" });
  await search.waitFor();
  const shown = () =>
    page.locator("[data-host-row]").evaluateAll((rows) =>
      rows.filter((node) => node.checkVisibility())
        .map((node) => node.dataset.hostRow)
    );
  const heading = page.getByRole("heading", { name: "Invite Only" });
  assert.deepEqual(await shown(), ["one.example", "three.example"]);
  await search.fill("music");
  assert.deepEqual(await shown(), ["two.example"]);
  assert(await heading.isHidden());
  await search.fill("bokks");
  await page.locator('[data-host-row="three.example"]').waitFor();
  assert.deepEqual(await shown(), ["three.example"]);
  await search.fill("nothing like it");
  await page.getByText("No hosts match.").waitFor();
  await search.fill("");
  assert.deepEqual(await shown(), ["one.example", "three.example"]);
  assert(await heading.isVisible());
  await page.unroute("**/host-search-fixture");
  await page.unroute("**/api/login/account-hosts?*");
}

async function smokeWithoutScript(browser, { ORIGIN }) {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    await page.goto(`${ORIGIN}/dev/login-picker?current=local-picker.test`);
    const picker = new URL(page.url());
    const href = await page.locator("a.row").first().getAttribute("href");
    assert.match(href, /^\/login\/select\?selection=/);
    await page.locator(".how > summary").click();
    assert(await page.getByText("Your host checks it’s you.").isVisible());
    await page.locator(".list summary").click();
    await page.getByRole("textbox", { name: "Handle" }).fill("alice.example");
    let sent;
    await page.route("**/oauth/login", (route) => {
      sent = new URLSearchParams(route.request().postData());
      return route.fulfill({ contentType: "text/html", body: "<p>Sent</p>" });
    });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Sent").waitFor();
    assert.equal(sent.get("handle"), "alice.example");
    assert.equal(sent.get("next"), picker.pathname + picker.search);
    assert.equal(sent.get("continuation"), "login_selection");
  } finally {
    await context.close();
  }
}
