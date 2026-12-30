import {
  assertEquals,
  assertStringIncludes,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import type { CreateAccountHostOption } from "../lib/create-account-hosts.ts";
import { hostSummary } from "../lib/host-friendly.ts";
import SignInForm, {
  createAccountHostHref,
  existingAccountHref,
} from "./SignInForm.tsx";

const directHost: CreateAccountHostOption = {
  name: "Example Host",
  host: "host.example",
  href: "https://host.example/signup",
  description: "Example",
  location: null,
  avatarUrl: null,
  signupStatus: "open",
  oauthAccountCreation: true,
  statusLabel: "Direct",
  recommended: false,
  recommendationLabel: null,
};

Deno.test("direct account creation defaults to identity-only", () => {
  assertEquals(
    createAccountHostHref(directHost, "/account"),
    "/oauth/create?host=host.example&next=%2Faccount&capability=identity&action=account",
  );
});

Deno.test("direct account creation preserves contextual capability upgrades", () => {
  assertEquals(
    createAccountHostHref(
      directHost,
      "/apps/create?new=1",
      "project",
      ["app", "media"],
      "app",
    ),
    "/oauth/create?host=host.example&next=%2Fapps%2Fcreate%3Fnew%3D1&intent=project&capability=app&capability=media&action=app",
  );
});

Deno.test("direct account creation rejects mismatched action capabilities", () => {
  assertThrows(
    () =>
      createAccountHostHref(
        directHost,
        "/apps/example",
        undefined,
        ["legacy_review"],
        "review",
      ),
    TypeError,
    'Invalid capability bundle for OAuth action "review"',
  );
});

Deno.test("direct account creation rejects management-only actions", () => {
  assertThrows(
    () =>
      createAccountHostHref(
        directHost,
        "/hosts/example.com/manage",
        undefined,
        ["host", "media"],
        "host_manage",
      ),
    TypeError,
    'Account creation is not available for OAuth action "host_manage"',
  );
});

Deno.test("direct create mode is create-only and uses the requested account copy", () => {
  const html = renderToString(h(SignInForm, {
    mode: "create",
    rich: true,
    returnTo:
      "/hosts/dns-claim-preview.atmosphereaccount.com/claim?publish=1&from=detected",
    action: "host_claim",
    capabilities: ["host", "media"],
    targetName: "DNS Claim Preview",
    createAccountHosts: [directHost],
    createAccountHostsEndpoint: "/api/login/account-hosts",
  }));

  assertStringIncludes(
    html,
    "Choose a host to store your account and keep it online.",
  );
  assertStringIncludes(
    html,
    "We’ll take you to its site to sign up, then bring you right back.",
  );
  assertStringIncludes(html, 'href="https://atstore.fyi/"');
  assertStringIncludes(html, "move it to another host later");
  assertStringIncludes(html, "<strong>you.com</strong>");
  assertEquals(html.includes('action="/oauth/login"'), false);
  assertEquals(html.includes('role="tab"'), false);
  assertEquals(html.includes("Atmosphere never receives"), false);
  assertStringIncludes(html, 'data-signup="open">Open<');
});

Deno.test("login from the create screen keeps what the person came to do", () => {
  const existingAccountUrl = new URL(
    existingAccountHref({
      returnTo:
        "/hosts/dns-claim-preview.atmosphereaccount.com/claim?publish=1&from=detected",
      action: "host_claim",
      capabilities: ["host", "media"],
      targetName: "DNS Claim Preview",
    }),
    "https://atmosphereaccount.com",
  );
  assertEquals(existingAccountUrl.pathname, "/signin");
  assertEquals(existingAccountUrl.searchParams.get("choose"), "another");
  assertEquals(
    existingAccountUrl.searchParams.get("next"),
    "/hosts/dns-claim-preview.atmosphereaccount.com/claim?publish=1&from=detected",
  );
  assertEquals(existingAccountUrl.searchParams.get("action"), "host_claim");
  assertEquals(
    existingAccountUrl.searchParams.get("name"),
    "DNS Claim Preview",
  );
  assertEquals(existingAccountUrl.searchParams.getAll("capability"), [
    "host",
    "media",
  ]);
});

Deno.test("invite-required hosts are not described as direct signup", () => {
  const html = renderToString(h(SignInForm, {
    mode: "create",
    action: "account",
    capabilities: ["identity"],
    createAccountHosts: [{
      ...directHost,
      signupStatus: "invite_required",
      statusLabel: "Direct",
    }],
  }));
  assertStringIncludes(html, 'data-signup="invite_required">Invite Only<');
  assertEquals(html.includes(">Direct<"), false);
});

Deno.test("sign-in mode links to one canonical contextual create page", () => {
  const html = renderToString(h(SignInForm, {
    returnTo: "/apps/tangled?review=compose",
    action: "review",
    capabilities: ["review"],
    targetName: "Tangled",
  }));
  const rawHref = html.match(
    /<a\b(?=[^>]*class="signin-create-account-link")(?=[^>]*href="([^"]+)")[^>]*>/,
  )?.[1]?.replaceAll("&amp;", "&");
  const url = new URL(rawHref ?? "", "https://atmosphereaccount.com");
  assertEquals(url.pathname, "/signin");
  assertEquals(url.searchParams.get("mode"), "create");
  assertEquals(url.searchParams.get("next"), "/apps/tangled?review=compose");
  assertEquals(url.searchParams.get("action"), "review");
  assertEquals(url.searchParams.getAll("capability"), ["review"]);
  assertEquals(html.includes("Already use Bluesky?"), false);
  assertEquals(html.includes("Enter your account handle"), false);
  assertStringIncludes(html, "Login with Atmosphere");
  assertStringIncludes(html, 'data-submit-label="Continue"');
  assertStringIncludes(
    html,
    '<button type="submit" class="signin-form-submit">Continue</button>',
  );
});

Deno.test("picker sign-in returns directly to the initiating login request", () => {
  const html = renderToString(h(SignInForm, {
    returnTo:
      "/login/select?client_id=https%3A%2F%2Fapp.example%2Fclient-metadata.json&return_uri=https%3A%2F%2Fapp.example%2Fcallback&state=state-1",
    action: "account",
    capabilities: ["identity"],
  }));
  assertStringIncludes(html, 'name="continuation" value="login_selection"');
});

Deno.test("management-only sign-in cannot offer account creation", () => {
  const html = renderToString(h(SignInForm, {
    returnTo: "/hosts/example.com/manage",
    action: "host_manage",
    capabilities: ["host", "media"],
  }));
  assertEquals(html.includes("Create an Atmosphere Account"), false);
});

Deno.test("create mode exposes recoverable errors as alerts", () => {
  const html = renderToString(h(SignInForm, {
    mode: "create",
    action: "account",
    capabilities: ["identity"],
    createAccountError: "That host is unavailable.",
    createAccountHostsUnavailable: true,
    createAccountHostsEndpoint: "/api/login/account-hosts",
  }));
  assertStringIncludes(html, 'role="alert"');
  assertStringIncludes(html, "That host is unavailable.");
  assertStringIncludes(html, "host list is temporarily unavailable");
  assertStringIncludes(html, "Try Again");
});

Deno.test("create mode remains inspectable but guards hosts when OAuth is unavailable", () => {
  const html = renderToString(h(SignInForm, {
    mode: "create",
    action: "account",
    capabilities: ["identity"],
    createAccountHosts: [directHost],
    createAccountStartUnavailable: true,
  }));
  assertStringIncludes(html, "Example Host");
  assertStringIncludes(html, 'aria-disabled="true"');
  assertEquals(html.includes('href="/oauth/create'), false);
});

Deno.test("non-OAuth signup links are not decorated with Atmosphere permissions", () => {
  assertEquals(
    createAccountHostHref(
      { ...directHost, oauthAccountCreation: false },
      "/apps/create",
      "project",
      ["app", "media"],
    ),
    "https://host.example/signup",
  );
});

Deno.test("prefilled inline account entry is the only preferred dialog focus", () => {
  for (
    const props of [{ initialHandle: "new.example" }, {
      manualAccountEntry: true,
    }]
  ) {
    const html = renderToString(
      h(SignInForm, {
        rememberedAccounts: [{ did: "did:plc:saved", handle: "saved.example" }],
        ...props,
      }),
    );
    assertEquals(
      (html.match(/data-dialog-initial-focus="true"/g) ?? []).length,
      1,
    );
    assertEquals(
      html.includes(
        'data-pending-label="Continuing…" data-dialog-initial-focus="true"',
      ),
      false,
    );
    assertStringIncludes(html, 'data-signin-disclosure="true" open');
  }
});

Deno.test("a signup row says who a host is for and has a separate preview", () => {
  const host = {
    ...directHost,
    description: "Who this host is for.",
    location: "Europe",
  };
  const render = (props: Record<string, unknown>) =>
    renderToString(h(SignInForm, {
      rich: true,
      mode: "create",
      createAccountHosts: [host],
      ...props,
    }));
  const html = render({ returnTo: "/account" });
  const signupLink = html.match(
    /<a\b[^>]*\bclass="signin-host-row[^"]*"[^>]*>[\s\S]*?<\/a>/,
  )?.[0] ?? "";

  assertStringIncludes(signupLink, 'href="/oauth/create?host=host.example');
  assertStringIncludes(signupLink, "next=%2Faccount");
  assertStringIncludes(signupLink, 'data-opening="Opening Example Host…"');
  assertStringIncludes(
    signupLink,
    'aria-label="Sign up with Example Host, Open"',
  );
  assertStringIncludes(signupLink, 'aria-describedby="about-host.example"');
  assertStringIncludes(
    signupLink,
    'id="about-host.example">Who this host is for.<',
  );
  // Few hosts share where they are, so that waits in the preview.
  assertEquals(signupLink.includes("Europe"), false);
  assertStringIncludes(signupLink, 'class="signin-host-arrow"');
  assertStringIncludes(signupLink, 'data-signup="open">Open<');
  assertStringIncludes(
    html,
    "We’ll take you to its site to sign up, then bring you right back.",
  );
  assertStringIncludes(
    render({ returnTo: "/login/select?txn=1", returnAppName: "Daytrip" }),
    "then bring you right back to <bdi>Daytrip</bdi>.",
  );

  const info = (html: string) =>
    html.match(/<a\b[^>]*\bclass="signin-host-info-button"[^>]*>/)?.[0] ?? "";
  assertStringIncludes(info(html), 'aria-label="About Example Host"');
  assertStringIncludes(info(html), 'aria-haspopup="dialog"');
  const page = new URL(
    info(html).match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&"),
    "https://atmosphereaccount.com",
  );
  assertEquals(page.pathname, "/hosts/host.example");
  assertStringIncludes(page.searchParams.get("from")!, "mode=create");
  assertEquals(info(html).includes("_blank"), false);

  // Another app is waiting on this one, so don't leave it.
  const waiting = info(render({ returnTo: "/login/select?state=opaque" }));
  assertStringIncludes(waiting, 'href="/hosts/host.example"');
  assertStringIncludes(waiting, 'target="_blank"');
});

Deno.test("a signup row stays quiet about a host that hasn't described itself", () => {
  const html = renderToString(h(SignInForm, {
    mode: "create",
    createAccountHosts: [
      { ...directHost, description: hostSummary({ description: "" }) },
    ],
  }));
  assertStringIncludes(html, 'aria-label="Sign up with Example Host, Open"');
  assertEquals(html.includes("signin-host-about"), false);
  assertEquals(html.includes("aria-describedby"), false);
});

Deno.test("only direct signup counts, including with a mixed or older appview", () => {
  for (const returnTo of ["/welcome", "/login/select?state=opaque"]) {
    const html = renderToString(h(SignInForm, {
      mode: "create",
      returnTo,
      createAccountHosts: [
        directHost,
        {
          ...directHost,
          host: "other.example",
          name: "Other",
          oauthAccountCreation: false,
        },
      ],
    }));
    assertStringIncludes(html, "1 host with direct signup");
    assertStringIncludes(html, 'href="/oauth/create?host=host.example');
    assertEquals(html.includes("other.example"), false);
    assertEquals(html.includes(directHost.href), false);
    if (returnTo.startsWith("/login")) {
      assertStringIncludes(html, "continuation=login_selection");
      assertEquals(html.includes('href="/hosts"'), false);
    }
  }
});

Deno.test("no direct options keeps an app signup in context", () => {
  const html = renderToString(h(SignInForm, {
    mode: "create",
    returnTo: "/login/select?state=opaque",
    createAccountHostsEndpoint: "/api/login/account-hosts",
    createAccountHosts: [{ ...directHost, oauthAccountCreation: false }],
  }));
  assertStringIncludes(html, "Direct signup is unavailable");
  assertStringIncludes(html, "Try Again");
  assertEquals(html.includes('target="_blank"'), false);
  assertEquals(html.includes('href="/hosts"'), false);
  assertEquals(html.includes("data-opening="), false);
});

Deno.test("host operators use an existing account", () => {
  for (
    const action of ["host_claim", "host_transfer", "host_manage"] as const
  ) {
    const html = renderToString(h(SignInForm, {
      action,
      capabilities: ["host", "media"],
      returnTo: "/hosts/test.example/claim",
    }));
    assertStringIncludes(html, 'name="handle"');
    assertEquals(html.includes("Create an Atmosphere Account"), false);
  }
});

Deno.test("a long host list starts short and says how much is left", () => {
  const html = renderToString(h(SignInForm, {
    mode: "create",
    createAccountHosts: Array.from({ length: 20 }, (_, i) => ({
      ...directHost,
      host: `host-${i}.example`,
    })),
  }));
  assertStringIncludes(html, "20 hosts");
  assertEquals(html.split("signin-host-info-button").length - 1, 12);
  assertStringIncludes(html, "Show 8 More…");
});

Deno.test("only a registered app name personalizes the return message", () => {
  for (const mode of ["create", "signin"] as const) {
    const props = {
      mode,
      continuation: "login_selection" as const,
      targetName: "Unverified label",
      returnTo: "/login/select?state=opaque",
    };
    const html = renderToString(
      h(SignInForm, { ...props, returnAppName: "My App" }),
    );
    assertStringIncludes(html, "<bdi>My App</bdi>");
    assertEquals(
      renderToString(h(SignInForm, props)).includes("<bdi>Unverified label"),
      false,
    );
  }
});

Deno.test("a saved account always goes through its host", () => {
  const html = renderToString(h(SignInForm, {
    rememberedAccounts: [
      {
        did: "did:plc:test",
        handle: "personal.example",
        accountHost: { host: "bsky.network", displayName: "Bluesky" },
      },
    ],
  }));
  const saved = html.slice(0, html.indexOf("<details"));
  assertStringIncludes(saved, 'action="/oauth/login"');
  assertStringIncludes(saved, 'name="handle" value="did:plc:test"');
  assertStringIncludes(saved, "Hosted by Bluesky");
  assertEquals(saved.includes("signin-return"), false);
});

Deno.test("locked sign-in only shows a remembered host for the bound DID", () => {
  const rememberedAccounts = [{
    did: "did:plc:test",
    handle: "user.example",
    accountHost: { host: "bsky.network", displayName: "Bluesky" },
  }];
  for (const initialDid of ["did:plc:test", "did:plc:other"]) {
    const html = renderToString(h(SignInForm, {
      initialDid,
      initialHandle: "user.example",
      lockInitialHandle: true,
      rememberedAccounts,
    }));
    assertEquals(
      html.includes("Opening Bluesky…"),
      initialDid === "did:plc:test",
    );
    assertEquals(html.includes("Saved Accounts"), false);
    assertEquals(html.includes('data-signin-preview="true"'), false);
  }
});

Deno.test("the full directory is a step away only when nothing would be lost", () => {
  const link = (props: Record<string, unknown>) =>
    renderToString(h(SignInForm, {
      mode: "create",
      createAccountHosts: [directHost],
      ...props,
    })).includes('<a href="/hosts">View All Hosts</a>');
  assertEquals(link({ returnTo: "/welcome" }), true);
  assertEquals(link({ returnTo: "/account" }), false);
  assertEquals(link({ returnTo: "/login/select?state=opaque" }), false);
  assertEquals(
    link({
      returnTo: "/hosts/host.example/claim",
      action: "host_claim",
      capabilities: ["host", "media"],
    }),
    false,
  );
});

Deno.test("cancelling sign-up isn't shown as something going wrong", () => {
  const html = renderToString(h(SignInForm, {
    mode: "create",
    createAccountError: "No account was created.",
    createAccountCancelled: true,
    createAccountHosts: [directHost],
  }));
  assertStringIncludes(html, '<p class="notice" role="status">');
  assertEquals(html.includes("notice-bad"), false);
});
