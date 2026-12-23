import {
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { renderToString } from "preact-render-to-string";
import type { AccountHost } from "../../../lib/account-hosts.ts";
import {
  buildLoginAppIdentityChecks,
  buildLoginAppReadiness,
  type LoginApp,
} from "../../../lib/atmosphere-login.ts";
import {
  loginEnvironmentLabel,
  loginEnvironmentStatusLabel,
} from "../../../lib/login-environment-display.ts";
import { handler as api } from "../../api/account/developer/apps.ts";
import {
  DeveloperAccessRecovery,
  DeveloperAppsPage,
  handler,
  LoginIdentityEditor,
  PreferredHostField,
} from "./apps.tsx";
import {
  deleteLoginEnvironmentAction,
  DeveloperAppDetailPage,
  handler as detailHandler,
} from "./apps/[...clientId].tsx";

const ACCOUNT = {
  user: { did: "did:plc:app", handle: "app.example" },
  accountType: "project" as const,
  avatarUrl: null,
  publicProfileHandle: null,
  accountHost: null,
  rememberedAccounts: [],
};

const PROFILE = {
  did: "did:plc:app",
  listingId: "at://did:plc:app/app.profile/main",
  profileUri: "at://did:plc:app/app.profile/main",
  slug: "example-app",
  name: "Example App",
  homepage: "https://example.app",
  logoUri: "https://example.app/icon.png",
  updatedAt: 1_700_000_000_000,
  loginAvailability: "available" as const,
  identityFingerprint: "test-profile-fingerprint",
};

const ENVIRONMENT = {
  clientId: "https://staging.example.app/oauth/client-metadata.json",
  appName: PROFILE.name,
  appUri: PROFILE.homepage,
  logoUri: PROFILE.logoUri,
  appDid: PROFILE.did,
  appProfileUri: PROFILE.profileUri,
  appProfileSlug: PROFILE.slug,
  linkStatus: "linked",
  identityAvailable: true,
  loginAvailability: "available",
  allowedReturnUris: ["https://staging.example.app/auth/selected"],
  allowedOrigins: [],
  status: "unverified",
  reviewStatus: "none",
  reviewRequestedAt: null,
  reviewNotes: null,
  reviewDecisionAt: null,
  reviewDecisionBy: null,
  reviewDecisionReason: null,
  reviewRevision: null,
  environmentRevision: "environment-1",
  contactDid: PROFILE.did,
  preferredAccountHost: null,
  registered: true,
} satisfies LoginApp;

Deno.test("developer settings derive app identity and treat client IDs as environments", () => {
  const html = renderToString(
    <DeveloperAppsPage
      account={ACCOUNT}
      handle="app.example"
      profile={PROFILE}
      apps={[ENVIRONMENT]}
      preferredHosts={[]}
      values={{
        clientId: "",
        allowedReturnUris: "",
        preferredAccountHost: "",
      }}
      error={null}
      saved={false}
      deleted
    />,
  );

  assertStringIncludes(html, "Login Environments");
  assertStringIncludes(html, 'id="main-content"');
  assertStringIncludes(html, "Add an Environment");
  assertStringIncludes(html, "staging.example.app");
  assertStringIncludes(html, "environments share one login identity");
  assertStringIncludes(html, "Login environment deleted.");
  assertStringIncludes(html, 'name="client_id"');
  assertStringIncludes(html, 'name="allowed_return_uris"');
  assertStringIncludes(html, 'data-submit-once="true"');
  assertStringIncludes(html, 'data-pending-label="Adding environment…"');
  assertEquals(html.includes('name="preferred_account_host"'), false);
  assertEquals(html.includes('name="app_name"'), false);
  assertEquals(html.includes('name="app_uri"'), false);
  assertEquals(html.includes('name="logo_uri"'), false);
  assertEquals(html.includes("Register apps"), false);
  assertEquals(html.includes("Registered apps"), false);
});

Deno.test("preferred host is only offered when the app has an eligible host", () => {
  assertEquals(
    renderToString(<PreferredHostField hosts={[]} value="" />),
    "",
  );
  const html = renderToString(
    <PreferredHostField
      hosts={[{
        host: "pds.example",
        displayName: "Example Host",
      } as AccountHost]}
      value="pds.example"
    />,
  );
  assertStringIncludes(html, 'name="preferred_account_host"');
  assertStringIncludes(html, "Example Host (pds.example)");
  // Without this the saved choice looks empty, and saving clears it.
  assertEquals(html.match(/<option[^>]* selected[^>]*>/g)?.length, 1);
  assertStringIncludes(
    html.match(/<option[^>]* selected[^>]*>/)?.[0] ?? "",
    'value="pds.example"',
  );
});

Deno.test("legacy no-app cleanup does not expose app registration", () => {
  const html = renderToString(
    <DeveloperAccessRecovery
      account={ACCOUNT}
      handle="app.example"
    />,
  );

  assertStringIncludes(html, "These Login Environments Are Unlinked");
  assertStringIncludes(html, 'id="main-content"');
  assertStringIncludes(
    html,
    'href="/account" aria-label="Back to Manage"',
  );
  assertStringIncludes(html, 'method="post" action="/oauth/add-account"');
  assertStringIncludes(
    html,
    'name="next" value="/account/developer/apps"',
  );
  assertStringIncludes(html, 'name="action" value="developer"');
  assertStringIncludes(html, 'name="capability" value="identity"');
  assertEquals(html.includes('name="intent"'), false);
  assertStringIncludes(html, "Use Another Account");
  assertEquals(html.includes('href="/apps/manage?new=1"'), false);
  assertEquals(html.includes('name="client_id"'), false);
});

Deno.test("developer setup collects a login identity without requesting listing access", () => {
  const html = renderToString(
    <LoginIdentityEditor
      account={ACCOUNT}
      handle="app.example"
      profile={null}
    />,
  );
  for (
    const field of ["name", "homepage", "logo", "identity_version", "owner"]
  ) assertStringIncludes(html, 'name="' + field + '"');
  assertStringIncludes(html, "Continue to Client Setup");
  assertEquals(html.includes('href="/apps'), false);
  assertEquals(html.includes('name="capability"'), false);
});
Deno.test("editing an identity shows the version and trust impact", () => {
  const html = renderToString(
    <LoginIdentityEditor
      account={ACCOUNT}
      handle="app.example"
      profile={PROFILE}
    />,
  );
  assertStringIncludes(html, "resets trust review");
  assertStringIncludes(html, 'name="identity_version" value="1700000000000"');
});
Deno.test("owners can remove an unavailable orphan environment from recovery", () => {
  const orphan = {
    ...ENVIRONMENT,
    appDid: null,
    appProfileUri: null,
    appProfileSlug: null,
    linkStatus: "relink_required" as const,
    identityAvailable: false,
    loginAvailability: "unlinked" as const,
  };
  const html = renderToString(
    <DeveloperAccessRecovery
      account={ACCOUNT}
      handle="app.example"
      orphanApps={[orphan]}
    />,
  );

  assertStringIncludes(html, "Unlinked Login Environments");
  assertStringIncludes(html, orphan.clientId);
  assertStringIncludes(html, 'name="action" value="delete-orphan"');
  assertStringIncludes(html, 'name="confirm_client_id"');
  assertStringIncludes(html, "Delete environment");
  assertStringIncludes(html, "gel-red");
  assertEquals(html.includes('class="cell cell-go" href="/account'), false);
});

Deno.test("environment detail keeps app identity read-only", () => {
  const html = renderToString(
    <DeveloperAppDetailPage
      account={ACCOUNT}
      profile={PROFILE}
      app={ENVIRONMENT}
      checks={[]}
      readiness={null}
      defaultOrigin="https://atmosphereaccount.com"
      values={{
        allowedReturnUris: ENVIRONMENT.allowedReturnUris.join("\n"),
        preferredAccountHost: "",
      }}
      claimedHosts={[]}
      reviewNotes=""
      error={null}
      message={null}
      status={200}
    />,
  );

  assertStringIncludes(html, "Edit Login Environment");
  assertStringIncludes(html, 'id="main-content"');
  assertStringIncludes(html, "The name, homepage and logo come from");
  assertStringIncludes(html, "Edit Login Identity");
  assertStringIncludes(html, 'name="allowed_return_uris"');
  assertStringIncludes(
    html,
    'name="expected_environment_revision" value="environment-1"',
  );
  assertStringIncludes(html, 'data-pending-label="Saving changes…"');
  assertStringIncludes(html, 'data-pending-label="Requesting review…"');
  assertStringIncludes(html, "gel-red");
  assertStringIncludes(html, "Delete Environment");
  assertStringIncludes(html, 'method="post"');
  assertStringIncludes(html, 'name="action" value="delete"');
  assertStringIncludes(html, 'name="confirm_client_id"');
  assertEquals(html.includes("?delete="), false);
  assertEquals(html.includes('name="app_name"'), false);
  assertEquals(html.includes('name="app_uri"'), false);
  assertEquals(html.includes('name="logo_uri"'), false);
});

Deno.test("delete environment action requires the rendered client ID and redirects", async () => {
  const calls: string[][] = [];
  const response = await deleteLoginEnvironmentAction(
    PROFILE.did,
    ENVIRONMENT.clientId,
    ENVIRONMENT.clientId,
    (ownerDid, clientId) => {
      calls.push([ownerDid, clientId]);
      return Promise.resolve(true);
    },
  );
  assertEquals(response.status, 303);
  assertEquals(
    response.headers.get("location"),
    "/account/developer/apps?deleted=1#login-environments",
  );
  assertEquals(calls, [[PROFILE.did, ENVIRONMENT.clientId]]);

  try {
    await deleteLoginEnvironmentAction(
      PROFILE.did,
      ENVIRONMENT.clientId,
      "https://other.example/client.json",
      () => {
        throw new Error("delete must not run");
      },
    );
    throw new Error("Expected stale delete confirmation to fail");
  } catch (error) {
    assertEquals(
      error instanceof Error ? error.message : String(error),
      "Reload this login environment before deleting it.",
    );
  }
});

Deno.test("moderated apps keep owner management while login is unavailable", () => {
  const profile = { ...PROFILE, loginAvailability: "moderated" as const };
  const environment = {
    ...ENVIRONMENT,
    loginAvailability: "moderated" as const,
    status: "trusted" as const,
    reviewStatus: "approved" as const,
  };
  const checks = buildLoginAppIdentityChecks(environment);
  const readiness = buildLoginAppReadiness(environment, checks);
  const html = renderToString(
    <DeveloperAppDetailPage
      account={ACCOUNT}
      profile={profile}
      app={environment}
      checks={checks}
      readiness={readiness}
      defaultOrigin="https://atmosphereaccount.com"
      values={{
        allowedReturnUris: environment.allowedReturnUris.join("\n"),
        preferredAccountHost: "",
      }}
      claimedHosts={[]}
      reviewNotes=""
      error={null}
      message={null}
      status={200}
    />,
  );

  assertStringIncludes(html, "Edit Login Environment");
  assertStringIncludes(html, 'name="allowed_return_uris"');
  assertStringIncludes(html, "Login unavailable");
  assertStringIncludes(html, "owner can still manage");
  assertEquals(readiness.state, "unavailable");
});

Deno.test("login environments use concise technical labels", () => {
  assertEquals(
    loginEnvironmentLabel("https://web.example.com/client.json"),
    "web.example.com",
  );
  assertEquals(
    loginEnvironmentLabel("http://localhost/client.json"),
    "Local development",
  );
  assertEquals(loginEnvironmentStatusLabel("unverified"), "Unverified");
});

Deno.test("developer limits follow the account, not the office it's in", async () => {
  type Handler = (ctx: unknown) => Promise<Response>;
  const { GET, POST } = handler as unknown as Record<string, Handler>;
  const detail = detailHandler as unknown as Record<string, Handler>;
  const list = api as unknown as Record<string, Handler>;
  const { __ATMOSPHERE_DB_RUNTIME_STATE__: db } = globalThis as unknown as {
    __ATMOSPHERE_DB_RUNTIME_STATE__: { client: unknown; migrated: boolean };
  };
  const before = { ...db };
  db.client = {
    execute: () => Promise.reject(new Error("no database here")),
  };
  db.migrated = true;
  const { error } = console;
  console.error = () => {};
  let from = 0;
  const ask = async (method: Handler, did: string, body?: string) => {
    const url = new URL("https://atmosphereaccount.com/account/developer/apps");
    const response = await method({
      url,
      params: { clientId: ENVIRONMENT.clientId },
      state: { user: { did, handle: "app.example" } },
      req: new Request(url, {
        method: body ? "POST" : "GET",
        body,
        headers: {
          "x-forwarded-for": `203.0.113.${++from % 250}`,
          ...(body ? { "content-length": "99999999" } : {}),
        },
      }),
    });
    await response.body?.cancel();
    return response.status;
  };
  /** How many it takes before this account is told to wait. */
  const until429 = async (method: Handler, did: string, body?: string) => {
    for (let asked = 0; asked < 200; asked++) {
      if (await ask(method, did, body) === 429) return asked;
    }
  };
  try {
    assertEquals(await until429(POST, "did:plc:one", "large"), 12);
    assertEquals(await ask(POST, "did:plc:two", "large"), 413);
    // Both pages count together.
    assertEquals(await until429(GET, "did:plc:one"), 60);
    assertEquals(await ask(detail.GET, "did:plc:one"), 429);
    assertEquals(await ask(detail.GET, "did:plc:two"), 503);
    assertEquals(await until429(list.GET, "did:plc:one"), 60);
    assertEquals(await ask(list.GET, "did:plc:two"), 200);
  } finally {
    Object.assign(db, before);
    console.error = error;
  }
});
