import {
  assertEquals,
  assertStringIncludes,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import { OAUTH_ACTIONS } from "../lib/oauth-action.ts";
import {
  authActionCopy,
  authMediaContext,
  AuthorizationExitLink,
  contextualAuthorizationBackNavigation,
  loginSelectionSignInRedirect,
  permissionStatusCopy,
  PermissionUpgradeForm,
  readSignInAuthorizationRequest,
  shouldUseExistingAccount,
  signedInAuthHeading,
  SignInPageContent,
} from "./signin.tsx";

Deno.test("sign-in authorization context rejects ambiguity and typos", () => {
  assertEquals(
    readSignInAuthorizationRequest(
      new URL(
        "https://atmosphereaccount.com/signin?next=%2Faccount&action=account&capability=identity",
      ),
    ).action,
    "account",
  );
  for (
    const query of [
      "action=account&action=admin&capability=identity",
      "action=typo&capability=identity",
      "permission=typo&action=account&capability=identity",
      "intent=typo&action=account&capability=identity",
      "next=https%3A%2F%2Fevil.example&action=account&capability=identity",
      "action=account&capability=",
    ]
  ) {
    assertThrows(() =>
      readSignInAuthorizationRequest(
        new URL(`https://atmosphereaccount.com/signin?${query}`),
      )
    );
  }

  const pickerPath =
    "%2Flogin%2Fselect%3Fclient_id%3Dhttps%253A%252F%252Fapp.example%26return_uri%3Dhttps%253A%252F%252Fapp.example%252Fcallback%26state%3Dopaque";
  assertEquals(
    readSignInAuthorizationRequest(
      new URL(
        `https://atmosphereaccount.com/signin?next=${pickerPath}&continuation=login_selection&action=account&capability=identity`,
      ),
    ).continuation,
    "login_selection",
  );
  assertThrows(() =>
    readSignInAuthorizationRequest(
      new URL(
        "https://atmosphereaccount.com/signin?next=%2Faccount&continuation=login_selection&action=account&capability=identity",
      ),
    )
  );
  assertThrows(() =>
    readSignInAuthorizationRequest(
      new URL(
        `https://atmosphereaccount.com/signin?next=${pickerPath}&action=account&capability=identity`,
      ),
    )
  );
  assertEquals(
    readSignInAuthorizationRequest(
      new URL(
        "https://atmosphereaccount.com/signin?action=account&capability=identity&choose=another&entry=manual",
      ),
    ).manualAccountEntry,
    true,
  );
});

Deno.test("host authorization has a safe contextual backlink", () => {
  assertEquals(
    contextualAuthorizationBackNavigation(
      "/hosts/pds.example.com/claim?publish=1",
      "host_claim",
    ),
    { href: "/hosts/pds.example.com", label: "Back to host" },
  );
  assertEquals(
    contextualAuthorizationBackNavigation(
      "/hosts/pds.example.com/manage",
      "host_manage",
    ),
    { href: "/hosts/pds.example.com", label: "Back to host" },
  );
  // One that was looked up may not be listed, so it has no page to go back to.
  assertEquals(
    contextualAuthorizationBackNavigation(
      "/hosts/pds.example.com/claim?publish=1&from=detected",
      "host_claim",
    ),
    { href: "/hosts/claim", label: "Back to search" },
  );
  assertEquals(
    contextualAuthorizationBackNavigation(
      "/hosts/pds.example.com/claim?transfer_intent=opaque",
      "host_transfer",
    ),
    {
      href: "/hosts/pds.example.com/manage",
      label: "Back to host management",
    },
  );
  assertEquals(
    contextualAuthorizationBackNavigation(
      "/hosts/pds.example.com/claim?dns_token=public-token",
      "host_claim",
      true,
    ),
    {
      href: "/hosts/pds.example.com/claim?dns_token=public-token",
      label: "Back to claim",
    },
  );
  assertEquals(
    contextualAuthorizationBackNavigation(
      "https://evil.example/hosts/pds.example.com/claim",
      "host_claim",
    ),
    null,
  );
});

Deno.test("authorization recovery states expose a safe exit", () => {
  for (
    const permissionState of [
      "denied",
      "partial",
      "concurrent",
      "required",
      "failed",
    ]
  ) {
    const html = renderToString(h(AuthorizationExitLink, {
      permissionState,
      returnTo: "/apps/grain?tab=details#review",
      action: "review",
    }));
    assertStringIncludes(
      html,
      'href="/apps/grain?tab=details#review"',
    );
    assertStringIncludes(html, ">Not Now</a>");
  }

  const unsafe = renderToString(h(AuthorizationExitLink, {
    permissionState: "denied",
    returnTo: "https://evil.example/leave",
    action: "account",
  }));
  assertStringIncludes(unsafe, 'href="/"');

  assertEquals(
    renderToString(h(AuthorizationExitLink, {
      permissionState: null,
      returnTo: "/account",
      action: "account",
    })),
    "",
  );
});

Deno.test("authorization exit does not reopen or replay the canceled action", () => {
  const html = renderToString(h(AuthorizationExitLink, {
    permissionState: "denied",
    returnTo:
      "/apps/grain?from=featured&favorite=save&review=compose&report=abc#likes",
    action: "favorite",
  }));
  assertEquals(html.includes("favorite=save"), false);
  assertEquals(html.includes("review=compose"), false);
  assertEquals(html.includes("report=abc"), false);
  assertStringIncludes(html, "from=featured");
  assertStringIncludes(html, "oauth_cancelled=favorite");
});

Deno.test("permission upgrade forms retain complete project context", () => {
  const html = renderToString(h(PermissionUpgradeForm, {
    user: { did: "did:plc:app", handle: "app.example" },
    displayName: "Example App",
    avatarUrl: "/api/registry/avatar/did%3Aplc%3Aapp",
    returnTo: "/apps/manage?new=1#profile",
    intent: "project",
    capabilities: ["app", "media"],
    action: "app",
    targetName: "Example App",
  }));

  assertStringIncludes(html, 'action="/oauth/login"');
  assertStringIncludes(html, 'method="GET" action="/oauth/login"');
  assertEquals(
    html.includes('method="POST" action="/oauth/login"'),
    false,
  );
  assertStringIncludes(html, 'action="/oauth/add-account"');
  assertStringIncludes(html, 'method="GET" action="/oauth/add-account"');
  assertEquals(
    html.includes('method="POST" action="/oauth/add-account"'),
    false,
  );
  assertStringIncludes(html, "Currently Signed In");
  assertStringIncludes(html, "Example App");
  assertStringIncludes(html, "app.example");
  assertStringIncludes(
    html,
    'src="/api/registry/avatar/did%3Aplc%3Aapp',
  );
  assertStringIncludes(html, "Use Another Account");
  assertStringIncludes(html, "Choose a saved account or enter another handle");
  assertStringIncludes(
    html,
    'name="handle" value="did:plc:app"',
  );
  assertEquals(html.includes('name="handle" value="app.example"'), false);
  assertEquals(count(html, 'name="intent" value="project"'), 2);
  assertEquals(
    count(html, 'name="next" value="/apps/manage?new=1#profile"'),
    2,
  );
  assertEquals(count(html, 'name="action" value="app"'), 2);
  assertEquals(count(html, 'name="name" value="Example App"'), 2);
  assertEquals(count(html, 'name="capability" value="app"'), 2);
  assertEquals(count(html, 'name="capability" value="media"'), 2);
  assertStringIncludes(html, "Approve and Continue");
  assertEquals(count(html, 'data-submit-once="true"'), 2);
  assertStringIncludes(html, 'data-pending-label="Opening sign-in…"');
  assertStringIncludes(html, "You’ll approve access with");
  assertStringIncludes(html, "return here automatically");
  assertStringIncludes(html, 'data-pending-label="Opening…"');
});

Deno.test("signed-in picker recovery keeps the nonpersistent continuation", () => {
  const html = renderToString(h(PermissionUpgradeForm, {
    user: { did: "did:plc:alice", handle: "alice.example" },
    returnTo:
      "/login/select?client_id=https%3A%2F%2Fapp.example&return_uri=https%3A%2F%2Fapp.example%2Fcallback&state=opaque",
    capabilities: ["identity"],
    action: "account",
    targetName: null,
    continuation: "login_selection",
  }));
  assertEquals(
    count(html, 'name="continuation" value="login_selection"'),
    2,
  );
});

Deno.test("identity-only confirmation does not claim to add permission", () => {
  const html = renderToString(h(PermissionUpgradeForm, {
    user: { did: "did:plc:admin", handle: "admin.example" },
    returnTo: "/admin/reviews",
    capabilities: ["identity"],
    action: "admin",
    targetName: null,
  }));

  assertStringIncludes(html, "Confirm and Continue");
  assertEquals(html.includes("Approve and Continue"), false);
  assertEquals(
    signedInAuthHeading(["identity"]),
    "Confirm your account",
  );
  assertEquals(
    signedInAuthHeading(["app", "media"]),
    "Approve access to continue",
  );
});

Deno.test("media permission gets explicit image-upload context", () => {
  assertEquals(authMediaContext(["app"]), null);
  assertEquals(
    authMediaContext(["app", "media"]),
    "This includes image uploads for the app or host profile.",
  );
});

Deno.test("review and Like copy retain the requested target", () => {
  const review = authActionCopy("review", "Grain");
  assertEquals(review.title, "Login to write a review of Grain");
  assertEquals(review.signInBody, "Login to write a review of Grain");

  const reviewManage = authActionCopy("review_manage", "Grain");
  assertStringIncludes(reviewManage.signInBody, "review of Grain");

  const favorite = authActionCopy("favorite", "Grain");
  assertStringIncludes(favorite.title, "like Grain");
  assertStringIncludes(favorite.upgradeBody("alice.example"), "like Grain");
  assertEquals(favorite.signInBody.includes("save"), false);
  assertEquals(favorite.signInBody.includes("favorite"), false);
  assertEquals(favorite.signInBody.includes("record"), false);
});

Deno.test("every OAuth action has fallback-page copy", () => {
  for (const action of OAUTH_ACTIONS) {
    const copy = authActionCopy(action, "Example");
    assertEquals(copy.eyebrow.length > 0, true, action);
    assertEquals(copy.signInBody.length > 0, true, action);
    assertEquals(copy.upgradeBody("alice.example").length > 0, true, action);
  }

  assertStringIncludes(
    authActionCopy("admin", null).signInBody,
    "authorized account",
  );
});

Deno.test("authorization recovery messages are brief and non-technical", () => {
  assertEquals(
    permissionStatusCopy("denied"),
    "You canceled sign-in. Nothing changed.",
  );
  assertEquals(
    permissionStatusCopy("partial"),
    "Your account host did not approve everything needed. Try again or choose another account.",
  );
  assertEquals(
    permissionStatusCopy("concurrent"),
    "Your account changed while this was open. Continue once more to finish safely.",
  );
  assertEquals(
    permissionStatusCopy("failed"),
    "Sign-in could not be completed. Check the handle and try again.",
  );
  assertEquals(permissionStatusCopy("required"), null);
});

Deno.test("create mode does not reuse or auto-continue the signed-in account", () => {
  assertEquals(shouldUseExistingAccount("signin"), true);
  assertEquals(shouldUseExistingAccount("create"), false);
  assertEquals(shouldUseExistingAccount("signin", true), false);

  const html = renderToString(h(SignInPageContent, {
    account: {
      user: { did: "did:plc:alice", handle: "alice.example" },
      avatarUrl: null,
      accountHost: null,
      rememberedAccounts: [{
        did: "did:plc:alice",
        handle: "alice.example",
        pictureUrl: "/alice.jpg",
      }],
    },
    next: "/apps/manage?new=1",
    capabilities: ["app", "media"],
    action: "app",
    targetName: "your app",
    permissionState: null,
    mode: "create",
    choosingAnotherAccount: false,
    allowAccountCreation: true,
    createAccountHosts: [],
    createAccountHostsUnavailable: false,
    createAccountHostsEndpoint: "/api/login/account-hosts",
    createAccountError: null,
    oauthConfigured: true,
  }));

  assertStringIncludes(html, '<div class="window-bar">');
  assertStringIncludes(
    html,
    '<div class="screen-body"><h1>Create Account</h1>',
  );
  assertStringIncludes(
    html,
    'aria-label="Login to an account you already have"',
  );
  assertEquals(html.includes("One account, every app"), false);
  assertStringIncludes(html, 'data-initial-mode="create"');
  assertStringIncludes(html, 'data-signin-page-copy="true"');
  assertStringIncludes(
    html,
    "Choose a host to store your account and keep it online.",
  );
  assertEquals(html.includes("Currently Signed In"), false);
  assertEquals(html.includes("Choose where your account will live"), false);
  assertEquals(html.includes("New account"), false);
});

Deno.test("another-account mode keeps the current session out of the chooser decision", () => {
  const html = renderToString(h(SignInPageContent, {
    account: {
      user: { did: "did:plc:alice", handle: "alice.example" },
      avatarUrl: null,
      accountHost: null,
      rememberedAccounts: [{
        did: "did:plc:alice",
        handle: "alice.example",
        pictureUrl: "/alice.jpg",
      }],
    },
    next: "/account",
    capabilities: ["identity"],
    action: "account",
    targetName: null,
    permissionState: "failed",
    mode: "signin",
    choosingAnotherAccount: true,
    allowAccountCreation: true,
    createAccountHosts: [],
    createAccountHostsUnavailable: false,
    createAccountHostsEndpoint: "/api/login/account-hosts",
    createAccountError: null,
    oauthConfigured: true,
  }));

  assertStringIncludes(html, 'name="handle"');
  assertEquals(html.includes("Enter your account handle"), false);
  assertStringIncludes(html, "Not Now");
  assertStringIncludes(html, 'role="alert"');
  assertEquals(html.includes("Currently Signed In"), false);
  assertStringIncludes(html, 'data-remembered-count="0"');
  assertEquals(count(html, 'name="choose" value="another"'), 1);
});

Deno.test("another-account mode lists only other saved accounts before manual entry", () => {
  const html = renderToString(h(SignInPageContent, {
    account: {
      user: { did: "did:plc:alice", handle: "alice.example" },
      avatarUrl: null,
      accountHost: null,
      rememberedAccounts: [
        {
          did: "did:plc:alice",
          handle: "alice.example",
          pictureUrl: "/alice.jpg",
        },
        { did: "did:plc:bob", handle: "bob.example", pictureUrl: "/bob.jpg" },
      ],
    },
    next: "/hosts/pds.example.com/claim",
    capabilities: ["host", "media"],
    action: "host_claim",
    targetName: "Example Host",
    permissionState: "required",
    mode: "signin",
    choosingAnotherAccount: true,
    manualAccountEntry: false,
    allowAccountCreation: true,
    createAccountHosts: [],
    createAccountHostsUnavailable: false,
    createAccountHostsEndpoint: "/api/login/account-hosts",
    createAccountError: null,
    oauthConfigured: true,
  }));

  assertStringIncludes(html, 'data-signin-disclosure="true"');
  assertStringIncludes(html, 'name="handle" value="did:plc:bob"');
  assertEquals(html.includes('value="did:plc:alice"'), false);
  // Edit swaps the list for one that takes accounts off this browser.
  assertStringIncludes(html, 'class="gel gel-slate gel-sm edit-toggle"');
  assertStringIncludes(html, 'action="/oauth/forget"');
  assertStringIncludes(
    html,
    'aria-label="Remove @bob.example from this browser"',
  );
  assertEquals(html.includes("Choose another account"), false);
  assertStringIncludes(html, "Add Another Account");
  assertEquals(html.includes("data-signin-show-manual"), false);
  assertStringIncludes(html, 'href="/hosts/pds.example.com/claim"');
  assertStringIncludes(html, 'aria-label="Back to claim"');
  assertStringIncludes(html, 'class="window-back gel gel-sm gel-red"');
  assertStringIncludes(html, ">Claim</a>");
  assertStringIncludes(html, 'data-submit-once="true"');
  assertStringIncludes(html, 'data-pending-label="Opening…"');
  assertStringIncludes(html, "You’ll sign in with");
  assertStringIncludes(html, "return here automatically");
});

function count(value: string, needle: string): number {
  return value.split(needle).length - 1;
}

Deno.test("legacy picker sign-in links preserve binding in the single picker", () => {
  const next =
    "/login/select?client_id=https%3A%2F%2Fapp.example%2Fclient.json&return_uri=https%3A%2F%2Fapp.example%2Fcallback&state=opaque&scope=atproto&selection=old-intent";
  const signin = new URL("https://login.atmosphereaccount.com/signin");
  signin.search = new URLSearchParams({
    next,
    continuation: "login_selection",
    action: "account",
    capability: "identity",
    choose: "another",
    handle: "@Alice.Example",
    permission: "failed",
  }).toString();
  const request = readSignInAuthorizationRequest(signin);
  const target = new URL(loginSelectionSignInRedirect(request)!, signin.origin);
  assertEquals(target.pathname, "/login/select");
  for (const key of ["client_id", "return_uri", "state", "scope"]) {
    assertEquals(
      target.searchParams.get(key),
      new URL(next, signin.origin).searchParams.get(key),
    );
  }
  assertEquals(target.searchParams.get("entry"), "manual");
  assertEquals(target.searchParams.get("handle"), "alice.example");
  assertEquals(target.searchParams.get("login_error"), "authorization_failed");
  assertEquals(target.searchParams.has("selection"), false);
  assertEquals(
    loginSelectionSignInRedirect({ ...request, requestedMode: "create" }),
    null,
  );
  assertEquals(
    loginSelectionSignInRedirect({
      ...request,
      capabilities: ["app", "media"],
    }),
    null,
  );
  assertEquals(
    loginSelectionSignInRedirect({
      ...request,
      next: "https://evil.example/login/select",
    }),
    null,
  );
  assertEquals(
    loginSelectionSignInRedirect(
      readSignInAuthorizationRequest(
        new URL("https://atmosphereaccount.com/signin?next=%2Faccount"),
      ),
    ),
    null,
  );
});

Deno.test("picker sign-in distinguishes failures from non-failure permission states", () => {
  const next =
    "/login/select?client_id=https%3A%2F%2Fapp.example&return_uri=https%3A%2F%2Fapp.example%2Fcallback&state=opaque";
  for (
    const [permission, expected] of [
      ["failed", "authorization_failed"],
      ["denied", "authorization_cancelled"],
      ["required", null],
      ["partial", null],
      ["concurrent", null],
      [null, null],
    ]
  ) {
    const url = new URL("https://login.atmosphereaccount.com/signin");
    url.search = new URLSearchParams({
      next,
      continuation: "login_selection",
      capability: "identity",
    }).toString();
    if (permission) url.searchParams.set("permission", permission);
    const redirect = new URL(
      loginSelectionSignInRedirect(readSignInAuthorizationRequest(url))!,
      url.origin,
    );
    assertEquals(redirect.searchParams.get("login_error"), expected);
    assertEquals(
      redirect.searchParams.get("entry"),
      expected ? "manual" : null,
    );
  }
});
