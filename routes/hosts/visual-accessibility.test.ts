import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.test("host detail puts the operator action before Technical Details", async () => {
  const [source, directorySource] = await Promise.all([
    Deno.readTextFile(new URL("./[host].tsx", import.meta.url)),
    Deno.readTextFile(new URL("../hosts.tsx", import.meta.url)),
  ]);
  const operatorAction = source.indexOf("<HostOperator");
  const technical = source.indexOf("Technical Details</summary>");

  assert(operatorAction >= 0);
  assert(technical > operatorAction);
  assertStringIncludes(source, "<SkyScreen");
  // Whoever runs it can get to work from the top of the page too.
  assert(source.indexOf('aria-label="Manage This Host"') >= 0);
  assert(source.indexOf('aria-label="Manage This Host"') < operatorAction);
  assertStringIncludes(source, 'title="Login"');
  // Anyone can look up a host. Logging in comes after.
  assertStringIncludes(directorySource, '<a href="/hosts/claim"');
});

Deno.test("host detail keeps the host's identity separate from its handle endings", async () => {
  const source = await Deno.readTextFile(
    new URL("./[host].tsx", import.meta.url),
  );

  assertEquals(source.match(/hostDirectoryDomain\(host\)/g)?.length, 1);
  assertStringIncludes(source, 'class="product-domain">');
  assertStringIncludes(source, 'label="Your Handle"');
  assertStringIncludes(source, "Or use a domain you own.");
});

Deno.test("host rows show a short account count and one link to the host", async () => {
  const source = await Deno.readTextFile(
    new URL("../hosts.tsx", import.meta.url),
  );

  assertStringIncludes(
    source,
    "copy.compactAccounts(host.observedAccountCount)",
  );
  assertEquals(source.match(/<a href=\{href\}>/g)?.length, 1);
});

Deno.test("host detail offers an account before anything else", async () => {
  const source = await Deno.readTextFile(
    new URL("./[host].tsx", import.meta.url),
  );
  const signup = source.indexOf('"Create Account"');
  const website = source.indexOf("Visit Website");
  assert(signup >= 0);
  assert(website > signup);
  // Apps come from ATStore, never from an operator's claim.
  assert(source.includes("hostApps(host.host)"));
  assert(!source.includes("getResolvedAppLinksForHost"));
});

Deno.test("a host's app opens with a button, and ATStore is a link below it", async () => {
  const source = await Deno.readTextFile(
    new URL("./[host].tsx", import.meta.url),
  );
  const open = source.indexOf("href={app.site}");
  const store = source.indexOf("href={app.url}");
  assert(open > source.indexOf('"Create Account"'));
  assert(store > open);
  // Creating an account stays the only blue button on the page.
  assertStringIncludes(
    source.slice(open - 80, open),
    'class="gel gel-silver gel-sm"',
  );
});

Deno.test("a host's Bluesky button says whose profile it opens", async () => {
  const source = await Deno.readTextFile(
    new URL("./[host].tsx", import.meta.url),
  );
  const button = source.indexOf("product-bsky");
  // After the two buttons people came for.
  assert(button > source.indexOf("Visit Website"));
  assertStringIncludes(
    source,
    "aria-label={`@${bskyHandle} on Bluesky (opens in a new tab)`}",
  );
  // Hosts can choose not to show it.
  assertStringIncludes(source, "host.bskyProfileVisible ?");
});

Deno.test("Technical Details slides open and nothing above it moves", async () => {
  const read = (path: string) =>
    Deno.readTextFile(new URL(path, import.meta.url));
  const [css, script] = await Promise.all([
    read("../../static/assets/screens.css"),
    read("../../static/host-details.js"),
  ]);
  // The script says how much longer the window got; its frame allows for that.
  assertStringIncludes(script, 'setProperty("--opened"');
  assertEquals(css.match(/var\(--opened, 0px\)/g)?.length, 2);
  const motion = css.indexOf("visibility 0.38s;");
  assert(motion > 0);
  // Shut, it's out of reach of the keyboard and screen readers too.
  assertStringIncludes(
    css,
    "content-visibility: visible;\n  visibility: hidden;",
  );
  assertStringIncludes(
    css.slice(css.lastIndexOf("@media", motion), motion),
    "prefers-reduced-motion: no-preference",
  );
});

Deno.test("host management labels every control and keeps its sections in order", async () => {
  const [manageSource, profileSaveSource] = await Promise.all([
    Deno.readTextFile(new URL("./[host]/manage.tsx", import.meta.url)),
    Deno.readTextFile(
      new URL("../../islands/HostProfileSaveButton.tsx", import.meta.url),
    ),
  ]);

  for (
    const fragment of [
      "<SkyScreen",
      // A copy from production can be read, never changed.
      '<fieldset class="manage-copy" disabled>',
      // Every typed answer has a label, and its error belongs to it.
      "<label for={id}>{label}</label>",
      'aria-invalid={error ? "true" : undefined}',
      '<label for="host-avatarUpload">Picture</label>',
      '<label for="host-description">Description</label>',
      "Show Bluesky Profile",
      "Show This Host",
      'role="radiogroup" aria-label="Who can join"',
      'role="status"',
      // Each group saves by itself.
      'action="save_listing"',
      'action="save_signup"',
      'action="save_account"',
      'action="save_advanced"',
      'value="validate"',
      "data-pending-label={pending}",
      "<span data-submit-once-label>{label}</span>",
      'pending="Saving visibility…"',
      'pending="Saving sign-up…"',
      'data-pending-label="Preparing account change…"',
      "managedHostSaveLocation(",
      "HostManageSavedStatus",
    ]
  ) {
    assertStringIncludes(manageSource, fragment);
  }
  assertEquals(
    manageSource.match(/notice-bad[^>]*role="alert"/g)?.length,
    manageSource.match(/role="alert"/g)?.length,
  );
  assertStringIncludes(profileSaveSource, '"Save Details"');
  assertStringIncludes(profileSaveSource, 'value="save_profile"');
  assertStringIncludes(profileSaveSource, "saved.value = true;");

  const order = [
    'id="public-presence"',
    'id="public-profile"',
    'id="directory-visibility"',
    'id="account-journeys"',
    'id="signup"',
    'id="account-links"',
    'id="ownership"',
    'id="managing-account"',
    // Handing the host over sits apart, after everything about ownership.
    'value="start_owner_transfer"',
    'id="advanced-settings"',
  ].map((part) => manageSource.indexOf(part));
  assert(order[0] >= 0);
  assertEquals(order, [...order].sort((a, b) => a - b));

  // Advanced opens by itself when there's something in it to see.
  for (
    const reason of [
      "validation || fieldErrors.serviceEndpoint || fieldErrors.manifestUrl",
      'savedSection === "advanced"}',
    ]
  ) {
    assertStringIncludes(manageSource, reason);
  }
});

Deno.test("host claim puts the current state before relay details", async () => {
  const source = await Deno.readTextFile(
    new URL("./[host]/claim.tsx", import.meta.url),
  );
  const currentState = source.indexOf("<ClaimBody");
  const relayDetails = source.indexOf("<ClaimTechnicalDetails");
  assert(currentState >= 0);
  assert(relayDetails > currentState);
  assertStringIncludes(source, "Technical Details</summary>");
  assertStringIncludes(source, "Someone already manages this host.");
  assertStringIncludes(source, "Manage Host");
  // Going back leaves one step at a time.
  assertStringIncludes(source, 'text: host ? "Back" : "Hosts"');
  assertStringIncludes(source, 'state === "dns" || state === "email-sent"');
  assertStringIncludes(source, 'ariaLabel="Copy DNS record name"');
  assertStringIncludes(source, 'ariaLabel="Copy DNS record value"');
  assertStringIncludes(source, '<fieldset class="claim-ways">');
  assertStringIncludes(source, "How Will You Prove It?</legend>");
  assertStringIncludes(source, "Show DNS Record");
  assertStringIncludes(source, 'value="request_dns"');
  assertStringIncludes(source, 'value="request_contact_email"');
  assertStringIncludes(source, 'value="confirm_contact_email"');
  assertStringIncludes(source, 'value="finalize_recovery"');
  assertStringIncludes(source, "Get a New DNS Record");
  assertStringIncludes(source, "Verify and Take Over");
  assertStringIncludes(source, "Verify and Start Recovery");
  assertStringIncludes(source, "Verify with DNS");
  // What protects people on both sides of a recovery or a hand-over.
  assertStringIncludes(source, "stays in charge during a 48-hour review");
  assertStringIncludes(source, "Until then, nothing changes.");
  assertStringIncludes(source, "To stop that, verify with");
  assertStringIncludes(source, 'dnsFailure === "record_not_found"');
  assertStringIncludes(source, 'dnsFailure === "dns_unavailable"');
  assertStringIncludes(
    source,
    'dnsFailure === "account_mismatch" ? dnsToken : null',
  );
  assertStringIncludes(source, 'role="status"');
  // Every error goes through one alert, above everything else.
  assertEquals(source.match(/role="alert"/g)?.length, 1);
  assert(
    source.indexOf('<p class="notice notice-bad" role="alert">{error}</p>') <
      currentState,
  );
  assertStringIncludes(source, "This host doesn’t list an email address");
  const start = source.indexOf('<dl class="list claim-record');
  assert(start >= 0);
  const dnsFields = source.slice(start, source.indexOf("</dl>", start));
  assert(
    dnsFields.indexOf("<dt>Type</dt>") < dnsFields.indexOf("<dt>Name</dt>"),
  );
  assert(
    dnsFields.indexOf("<dt>Name</dt>") < dnsFields.indexOf("<dt>Value</dt>"),
  );
});

Deno.test("email claim links are scanner-safe and require explicit confirmation", async () => {
  const source = await Deno.readTextFile(
    new URL("./[host]/claim.tsx", import.meta.url),
  );

  for (
    const fragment of [
      'url.searchParams.has("email_token")',
      'clean.searchParams.delete("email_token")',
      '"HttpOnly"',
      '"SameSite=Lax"',
      '"referrer-policy": "no-referrer"',
      '"x-robots-tag": "noindex, nofollow"',
      'name="action" value="confirm_contact_email"',
      'pending="Checking your link…"',
      "Claim This Host",
    ]
  ) {
    assertStringIncludes(source, fragment);
  }
});

Deno.test("DNS recovery reserves one notification sender before delivery", async () => {
  const source = await Deno.readTextFile(
    new URL("./[host]/claim.tsx", import.meta.url),
  );
  const branch = source.slice(
    source.indexOf('result.reason === "recovery_pending"'),
  );
  const reserve = branch.indexOf(
    "reserveAccountHostClaimRecoveryNotification(",
  );
  const send = branch.indexOf("notifyHostContactEmailOfDnsRecovery(");
  assert(reserve >= 0);
  assert(send > reserve);
  assertStringIncludes(branch, "if (notificationReservation)");
  assertStringIncludes(
    branch,
    "notificationReservation.expectedEmailFingerprint",
  );
  assertStringIncludes(branch, 'reason: "contact_changed"');
  assertStringIncludes(branch, "attemptedAt: notificationAttemptedAt");
});

Deno.test("email-derived managers see pending DNS recovery", async () => {
  const source = (await Deno.readTextFile(
    new URL("./[host]/manage.tsx", import.meta.url),
  )).replace(/\s+/g, " ");

  for (
    const fragment of [
      "getPendingAccountHostClaimRecovery(host.host)",
      'claim?.method === "pds_contact_email"',
      "recovery.currentOwnerDid === activeDid",
      "DNS Recovery in Progress",
      "DNS is authoritative",
      "48-hour review",
      "formatRecoveryTime(pendingRecovery.eligibleAt)",
      'href="mailto:contact@atmosphereaccount.com"',
      "cancels the pending recovery",
      "Strengthen Ownership with DNS",
    ]
  ) {
    assertStringIncludes(source, fragment);
  }
});

Deno.test("host claim methods and recovery say why a way is unavailable", async () => {
  const [source, styles] = await Promise.all([
    Deno.readTextFile(new URL("./[host]/claim.tsx", import.meta.url)),
    Deno.readTextFile(
      new URL("../../static/assets/claim.css", import.meta.url),
    ),
  ]);
  assertStringIncludes(
    source,
    '<div class="cell claim-way-off" role="status">',
  );
  assertStringIncludes(source, ">Check Again</a>");
  // Grey enough to look switched off, dark enough to read on white.
  assertStringIncludes(styles, ".claim-way-off {");
  assertStringIncludes(styles, "color: #55657d;");
  // Long records wrap instead of pushing the Copy button off the screen.
  assertStringIncludes(styles, ".claim-record code {");
  assertStringIncludes(styles, "overflow-wrap: anywhere;");
});

Deno.test("a success notice does not replace an available host backlink", async () => {
  const source = await Deno.readTextFile(
    new URL("./[host]/manage.tsx", import.meta.url),
  );
  assertStringIncludes(
    source,
    "const publicHostPageIsReady = !!host && isAccountHostPubliclyListable(host);",
  );
  assertEquals(source.includes("!!host && !notice"), false);
});

Deno.test("rows, choices and buttons stay big enough for a finger", async () => {
  const kit = await Deno.readTextFile(
    new URL("../../static/assets/kit.css", import.meta.url),
  );
  const heightOf = (selector: string) => {
    const rule = kit.split(`\n${selector} {`)[1]?.split("}")[0] ?? "";
    return Number(rule.match(/min-height: ([\d.]+)rem/)?.[1] ?? 0) * 16;
  };
  for (const selector of [".gel", ".cell", ".segments > :is(a, label)"]) {
    assert(heightOf(selector) >= 44, `${selector} is ${heightOf(selector)}px`);
  }
});

Deno.test("long names, handles and domains stay inside their rows", async () => {
  const kit = await Deno.readTextFile(
    new URL("../../static/assets/kit.css", import.meta.url),
  );
  const screens = await Deno.readTextFile(
    new URL("../../static/assets/screens.css", import.meta.url),
  );
  for (
    const [styles, selector] of [
      [kit, ".cell-main"],
      [kit, ".cell-value"],
      [screens, ".product-domain, .product-count"],
    ]
  ) {
    const rule = styles.split(`\n${selector} {`)[1]?.split("}")[0] ?? "";
    assertStringIncludes(rule, "overflow-wrap: anywhere", selector);
  }
  // Cards in the list are all one height, so these are cut short there. The
  // host's own page has them in full.
  for (
    const selector of [".host-row h3 a", ".host-row-domain > :first-child"]
  ) {
    const rule = screens.split(`\n${selector} {`)[1]?.split("}")[0] ?? "";
    for (const part of ["min-width: 0", "text-overflow: ellipsis"]) {
      assertStringIncludes(rule, part, selector);
    }
  }
});
