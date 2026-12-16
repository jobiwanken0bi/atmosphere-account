import {
  assertEquals,
  assertStringIncludes,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import type { CreateAccountHostOption } from "../lib/create-account-hosts.ts";
import SignInForm, { createAccountHostHref } from "./SignInForm.tsx";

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

  assertStringIncludes(html, "Your host is where your account lives");
  assertEquals(
    (html.match(/class="signin-create-explainer-heading"/g) ?? []).length,
    2,
  );
  assertStringIncludes(html, 'href="https://atstore.fyi/"');
  assertStringIncludes(html, "Your account is yours");
  assertStringIncludes(html, "<strong>you.com</strong>");
  assertStringIncludes(html, "Choose an account host");
  assertEquals(html.includes('action="/oauth/login"'), false);
  assertEquals(html.includes('role="tab"'), false);
  assertEquals(html.includes("Atmosphere never receives"), false);
  assertStringIncludes(html, "Open signup");

  const existingAccountHref = html.match(
    /class="signin-existing-account-link">[\s\S]*?<a href="([^"]+)"/,
  )?.[1]?.replaceAll("&amp;", "&");
  const existingAccountUrl = new URL(
    existingAccountHref ?? "",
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
  assertStringIncludes(html, "Invite required");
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
  assertEquals(html.includes("Create an Atmosphere account"), false);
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
  assertStringIncludes(html, "host directory is temporarily unavailable");
  assertStringIncludes(html, "Try loading hosts again");
});

Deno.test("create mode remains inspectable but guards hosts when OAuth is unavailable", () => {
  const html = renderToString(h(SignInForm, {
    mode: "create",
    action: "account",
    capabilities: ["identity"],
    createAccountHosts: [directHost],
    createAccountStartUnavailable: true,
  }));
  assertStringIncludes(html, "Your host is where your account lives");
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

Deno.test("host information has a separate control from starting signup", () => {
  const host = {
    ...directHost,
    description:
      "A detailed description shown only after opening host details.",
    location: "Europe",
  };
  const html = renderToString(h(SignInForm, {
    rich: true,
    mode: "create",
    createAccountHosts: [host],
    returnTo: "/account",
  }));
  const signupLink = html.match(
    /<a\b[^>]*\bclass="signin-host-row[^"]*"[^>]*>[\s\S]*?<\/a>/,
  )?.[0] ?? "";

  assertStringIncludes(signupLink, 'href="/oauth/create?host=host.example');
  assertStringIncludes(signupLink, "next=%2Faccount");
  assertStringIncludes(signupLink, "Example Host");
  assertStringIncludes(signupLink, 'data-opening="Opening Example Host…"');
  assertStringIncludes(html, "your host’s site");
  assertEquals(signupLink.includes("<button"), false);
  assertStringIncludes(html, 'aria-label="About Example Host"');
  assertStringIncludes(html, 'aria-haspopup="dialog"');
  assertStringIncludes(html, "Open signup");
  assertStringIncludes(html, "Europe");
  assertEquals(html.includes(host.description), false);
  assertEquals(html.includes('role="dialog"'), false);
});

Deno.test("only same-tab signup has a pending host destination", () => {
  const html = renderToString(h(SignInForm, {
    mode: "create",
    createAccountHosts: [{ ...directHost, oauthAccountCreation: false }],
  }));
  assertStringIncludes(html, 'target="_blank"');
  assertEquals(html.includes("data-opening="), false);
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

Deno.test("saved local switches keep their host context without promising another sign-in", () => {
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
  assertStringIncludes(saved, 'action="/oauth/switch"');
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
    assertEquals(html.includes("Saved accounts"), false);
    assertEquals(html.includes('data-signin-preview="true"'), false);
  }
});
