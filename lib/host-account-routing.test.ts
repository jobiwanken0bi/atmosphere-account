import type { AccountHost } from "./account-hosts.ts";
import {
  buildHostAccountRoute,
  hostAccountSettingsUrl,
  hostWebsiteUrl,
} from "./host-account-routing.ts";

function assert(
  condition: unknown,
  message = "Assertion failed",
): asserts condition {
  if (!condition) throw new Error(message);
}

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`Expected ${e}, got ${a}`);
}

function host(overrides: Partial<AccountHost> = {}): AccountHost {
  return {
    host: "example.host",
    displayName: "Example Host",
    description: "A test host.",
    dataLocation: null,
    inferredLocation: null,
    inferredLocationSource: null,
    inferredLocationCheckedAt: null,
    inferredLocationEvidenceJson: null,
    homepageUrl: "https://example.host",
    signupUrl: "https://example.host/signup",
    serviceEndpoint: "https://pds.example.host",
    accountManagementUrl: null,
    dashboardUrl: null,
    capabilityManifestUrl: null,
    capabilitiesJson: null,
    supportUrl: "https://example.host/support",
    profileHandle: "example.host",
    profileDid: null,
    bskyProfileVisible: true,
    avatarUrl: null,
    claimHandle: "example.host",
    claimDid: null,
    signupStatus: "open",
    verificationStatus: "claimed",
    source: "seeded",
    matchPatterns: ["example.host"],
    serviceRecordUri: null,
    serviceRecordCid: null,
    serviceObservedAt: null,
    publicIntentStatus: "unknown",
    publicIntentSource: null,
    publicIntentCheckedAt: null,
    publicIntentAttemptedAt: null,
    publicIntentEvidenceJson: null,
    profileCheckedAt: null,
    observedAccountCount: 0,
    observedActiveAccountCount: 0,
    lastActiveAt: null,
    lastIndexedAccountAt: null,
    lastCheckedAt: null,
    lastObservedAt: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

Deno.test("the Website action uses the host introduction and preserves operator choices", () => {
  const bluesky = host({
    host: "bsky.network",
    verificationStatus: "observed",
    homepageUrl: "https://bsky.app",
    signupUrl: "https://bsky.app/",
  });
  assertEquals(hostWebsiteUrl(bluesky), "https://bsky.social/about");
  for (
    const changes of [
      { verificationStatus: "claimed" as const },
      { verificationStatus: "verified" as const },
      { serviceRecordUri: "at://operator.example/host/profile" },
    ]
  ) {
    assertEquals(
      hostWebsiteUrl({
        ...bluesky,
        ...changes,
        homepageUrl: "https://host.example.org/about",
      }),
      "https://host.example.org/about",
    );
    assertEquals(
      hostWebsiteUrl({ ...bluesky, ...changes, homepageUrl: null }),
      null,
    );
  }
});

Deno.test("a missing or invalid website never becomes a signup or server link", () => {
  for (
    const homepageUrl of [
      null,
      "",
      "http://example.com/",
      "https://host.example/about",
      "https://127.0.0.1/",
      "javascript:alert(1)",
    ]
  ) {
    assertEquals(hostWebsiteUrl(host({ homepageUrl })), null);
  }
  assertEquals(
    hostWebsiteUrl(host({ verificationStatus: "observed" })),
    "https://example.host/",
  );
});

Deno.test("buildHostAccountRoute derives the reference account page from the PDS endpoint", () => {
  const route = buildHostAccountRoute({ host: host() });

  assert(route);
  assertEquals(
    route.accountManagementUrl,
    "https://pds.example.host/account",
  );
  assertEquals(route.source, "derived_service_endpoint");
  assertEquals(route.directoryUrl, "/hosts/example.host");
});

Deno.test("buildHostAccountRoute prefers explicit account management URL", () => {
  const route = buildHostAccountRoute({
    host: host({
      accountManagementUrl: "https://accounts.example.host/manage",
    }),
  });

  assert(route);
  assertEquals(
    route.accountManagementUrl,
    "https://accounts.example.host/manage",
  );
  assertEquals(route.source, "explicit_account_management_url");
});

Deno.test("buildHostAccountRoute rejects unsafe persisted account management URLs", () => {
  const unsafeValues = [
    "/account",
    "http://example.host/account",
    "https://user:pass@example.host/account",
    "https://localhost/account",
    "https://127.0.0.1/account",
  ];

  for (const value of unsafeValues) {
    const route = buildHostAccountRoute({
      host: host({ accountManagementUrl: value }),
    });

    assert(route);
    assertEquals(
      route.accountManagementUrl,
      "https://pds.example.host/account",
    );
    assertEquals(route.source, "derived_service_endpoint");
  }
});

Deno.test("buildHostAccountRoute rejects unsafe legacy dashboard URLs", () => {
  const route = buildHostAccountRoute({
    host: host({
      accountManagementUrl: null,
      dashboardUrl: "/account",
    }),
  });

  assert(route);
  assertEquals(route.accountManagementUrl, "https://pds.example.host/account");
  assertEquals(route.source, "derived_service_endpoint");
});

Deno.test("buildHostAccountRoute keeps a known legacy URL ahead of the derived route", () => {
  const route = buildHostAccountRoute({
    host: host({
      dashboardUrl: "https://accounts.example.host/settings",
    }),
  });

  assert(route);
  assertEquals(
    route.accountManagementUrl,
    "https://accounts.example.host/settings",
  );
  assertEquals(route.source, "legacy_dashboard_url");
});

Deno.test("buildHostAccountRoute normalizes a PDS endpoint to its origin", () => {
  const route = buildHostAccountRoute({
    host: host({
      serviceEndpoint: "https://pds.example.host/xrpc?ignored=1#ignored",
      dashboardUrl: null,
    }),
  });

  assert(route);
  assertEquals(route.accountManagementUrl, "https://pds.example.host/account");
  assertEquals(route.source, "derived_service_endpoint");
});

Deno.test("buildHostAccountRoute does not fall back to homepage as an account page", () => {
  const route = buildHostAccountRoute({
    host: host({
      serviceEndpoint: null,
      accountManagementUrl: null,
      dashboardUrl: null,
      homepageUrl: "https://marketing.example.host",
    }),
  });

  assert(route);
  assertEquals(route.accountManagementUrl, null);
  assertEquals(route.source, "unknown");
});

Deno.test("buildHostAccountRoute can use OAuth-observed lookup before a full host row exists", () => {
  const route = buildHostAccountRoute({
    host: null,
    lookup: {
      host: "observed.host",
      displayName: "Observed Host",
      endpoint: "https://pds.observed.host",
      verificationStatus: "observed",
    },
  });

  assert(route);
  assertEquals(route.displayName, "Observed Host");
  assertEquals(
    route.accountManagementUrl,
    "https://pds.observed.host/account",
  );
  assertEquals(route.source, "derived_service_endpoint");
});

Deno.test("a host's own account page comes before the one we found", () => {
  const known = host({ host: "eurosky.social" });
  const accountManagementUrl = "https://accounts.eurosky.social/";
  assertEquals(
    hostAccountSettingsUrl({ ...known, accountManagementUrl }),
    accountManagementUrl,
  );
  assertEquals(hostAccountSettingsUrl(known), "https://eurosky.social/account");
  // Nobody runs Bluesky's page here, so what's saved is out of date.
  const bluesky = host({
    host: "bsky.network",
    accountManagementUrl: "https://bsky.app/settings",
    verificationStatus: "observed",
  });
  assertEquals(hostAccountSettingsUrl(bluesky), "https://bsky.social/account");
  assertEquals(
    hostAccountSettingsUrl({ ...bluesky, host: "you.example" }),
    "https://bsky.app/settings",
  );
  assertEquals(
    hostAccountSettingsUrl({ ...bluesky, serviceRecordUri: "at://bsky" }),
    "https://bsky.app/settings",
  );
  // All that's left when the directory can't be reached.
  assertEquals(
    hostAccountSettingsUrl({ host: "eurosky.social" }),
    "https://eurosky.social/account",
  );
  assertEquals(hostAccountSettingsUrl(host()), null);
  assertEquals(hostAccountSettingsUrl(null), null);
});
