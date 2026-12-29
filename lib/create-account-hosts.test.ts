import {
  type AccountHost,
  listSeededAccountHostFallback,
} from "./account-hosts.ts";
import {
  type CreateAccountHostOption,
  HOST_CAPABILITY_OAUTH_ACCOUNT_CREATION,
  hostSignupPage,
  isCreateAccountHostEligible as eligible,
  listCreateAccountHostOptions,
  matchingPreviewSignups,
  sortCreateAccountHostOptions,
  supportsOAuthAccountCreation,
} from "./create-account-hosts.ts";

function isCreateAccountHostEligible(host: AccountHost, at: number): boolean {
  return eligible(host, at, {
    host: host.host,
    serviceEndpoint: "https://host.example.com",
    supported: host.capabilitiesJson !== null,
    signupStatus: null,
    issuer: "https://host.example.com",
    checkedAt: at,
    expiresAt: at + 1000,
  });
}

function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}, got ${String(actual)}`);
  }
}

Deno.test("preview signup requires a matching public host, endpoint and availability", () => {
  const base: AccountHost = {
    ...listSeededAccountHostFallback()[0],
    host: "host.example.com",
    source: "seeded",
    signupStatus: "open",
    serviceEndpoint: "https://host.example.com",
    observedActiveAccountCount: 10,
    lastIndexedAccountAt: Date.now(),
    lastActiveAt: null,
    conformanceExpiresAt: null,
  };
  const index = new Map([[base.host, "open"]] as const);
  const status = (changes: Partial<AccountHost>) =>
    matchingPreviewSignups([{ ...base, ...changes }], index).get(base.host);
  assertEquals(status({}), "open");
  assertEquals(status({ signupStatus: "unknown" }), "open");
  assertEquals(status({ signupStatus: "invite_required" }), undefined);
  assertEquals(status({ signupStatus: "closed" }), undefined);
  assertEquals(
    status({ serviceEndpoint: "https://other.example.com" }),
    undefined,
  );
  assertEquals(status({ operatorListingOptIn: false }), undefined);
  assertEquals(status({ observedActiveAccountCount: 0 }), undefined);
  assertEquals(matchingPreviewSignups([base], new Map()).size, 0);
});

Deno.test("create-account hosts must enable direct OAuth creation", () => {
  const now = 1_000_000_000;
  const base = {
    ...listSeededAccountHostFallback()[0],
    host: "host.example.com",
    signupStatus: "open" as const,
    signupUrl: "https://host.example.com/signup",
    serviceEndpoint: "https://host.example.com",
    capabilitiesJson: JSON.stringify([{
      id: HOST_CAPABILITY_OAUTH_ACCOUNT_CREATION,
      status: "account.atmosphere.host.defs#capabilitySupported",
    }]),
    observedActiveAccountCount: 10,
    lastIndexedAccountAt: now,
    lastActiveAt: now,
  };

  assertEquals(isCreateAccountHostEligible(base, now), true);
  assertEquals(
    isCreateAccountHostEligible({ ...base, capabilitiesJson: null }, now),
    false,
  );
  assertEquals(
    isCreateAccountHostEligible(
      { ...base, observedActiveAccountCount: 0 },
      now,
    ),
    false,
  );
  assertEquals(
    isCreateAccountHostEligible({
      ...base,
      source: "observed",
      verificationStatus: "observed",
    }, now),
    false,
  );
  assertEquals(
    isCreateAccountHostEligible({ ...base, signupStatus: "closed" }, now),
    false,
  );
  // Direct OAuth does not use this legacy signup link.
  assertEquals(
    isCreateAccountHostEligible({
      ...base,
      signupUrl: "http://host.example.com/signup",
    }, now),
    true,
  );
});

Deno.test("OAuth account creation requires an explicit supported capability", () => {
  const base = {
    ...listSeededAccountHostFallback()[0],
    serviceEndpoint: "https://host.example.com",
    capabilitiesJson: JSON.stringify([{
      id: HOST_CAPABILITY_OAUTH_ACCOUNT_CREATION,
      status: "account.atmosphere.host.defs#capabilitySupported",
    }]),
  };
  assertEquals(supportsOAuthAccountCreation(base), true);
  assertEquals(
    supportsOAuthAccountCreation({
      ...base,
      capabilitiesJson: JSON.stringify([{
        id: HOST_CAPABILITY_OAUTH_ACCOUNT_CREATION,
        status: "account.atmosphere.host.defs#capabilityPlanned",
      }]),
    }),
    false,
  );
  assertEquals(
    supportsOAuthAccountCreation({ ...base, capabilitiesJson: "not json" }),
    false,
  );
});

Deno.test("selfhosted.social advertises direct OAuth account creation", () => {
  const host = listSeededAccountHostFallback().find((item) =>
    item.host === "selfhosted.social"
  );
  assertEquals(!!host, true);
  assertEquals(host?.signupUrl, "https://selfhosted.social/signup");
  assertEquals(supportsOAuthAccountCreation(host!), true);
});

function signupChoices(hosts: AccountHost[]): CreateAccountHostOption[] {
  return hosts.map((host) => ({
    name: host.host,
    host: host.host,
    href: `https://${host.host}/signup`,
    description: "Test host",
    location: null,
    avatarUrl: null,
    signupStatus: host.host.startsWith("open") ? "open" : "invite_required",
    oauthAccountCreation: true,
    statusLabel: "",
    recommended: host.host === "invite-big.example",
    recommendationLabel: host.host === "invite-big.example"
      ? "Recommended by Test app"
      : null,
  }));
}

Deno.test("signup choices put popular open hosts before invite hosts, including app recommendations", () => {
  const base = listSeededAccountHostFallback()[0];
  const hosts = [
    { ...base, host: "invite-big.example", observedAccountCount: 1000 },
    { ...base, host: "open-small.example", observedAccountCount: 10 },
    { ...base, host: "invite-small.example", observedAccountCount: 2 },
    { ...base, host: "open-big.example", observedAccountCount: 100 },
  ];
  const choices = signupChoices(hosts);
  const sorted = sortCreateAccountHostOptions(choices, hosts);
  assertEquals(
    sorted.map((host) => host.host).join(","),
    "open-big.example,open-small.example,invite-big.example,invite-small.example",
  );
  assertEquals(sorted[2].recommendationLabel, "Recommended by Test app");
  assertEquals(choices[0].host, "invite-big.example");
});

Deno.test("signup choices start with established hosts that are for anyone", () => {
  const base = listSeededAccountHostFallback()[0];
  const kinds = {
    "open-app.example": "app",
    "open-anyone.example": "general",
    "open-new.example": "general",
    "invite-anyone.example": "general",
  } as const;
  const hosts = [
    { ...base, host: "open-app.example", observedAccountCount: 9_000 },
    { ...base, host: "open-new.example", observedAccountCount: 8 },
    { ...base, host: "open-anyone.example", observedAccountCount: 2_000 },
    { ...base, host: "invite-anyone.example", observedAccountCount: 50_000 },
  ];
  const choices = signupChoices(hosts).map((choice) => ({
    ...choice,
    kind: kinds[choice.host as keyof typeof kinds],
  }));
  assertEquals(
    sortCreateAccountHostOptions(choices, hosts).map(({ host }) => host).join(),
    "open-anyone.example,open-app.example,open-new.example,invite-anyone.example",
  );
});

Deno.test("an unclaimed host can't choose where people are sent to sign up", () => {
  const host = {
    ...listSeededAccountHostFallback()[0],
    host: "pds.touchgrass.network",
    source: "observed" as const,
    verificationStatus: "observed" as const,
    signupStatus: "open" as const,
    signupUrl: "https://somewhere-else.com/join",
  };
  // The page we found ourselves, whole.
  assertEquals(hostSignupPage(host), "https://touchgrass.network/#/register");
  assertEquals(hostSignupPage({ ...host, host: "host.example.com" }), null);
  assertEquals(
    hostSignupPage({ ...host, verificationStatus: "claimed" }),
    "https://somewhere-else.com/join",
  );
  assertEquals(hostSignupPage({ ...host, signupStatus: "closed" }), null);
});

Deno.test("a crowd on the create page reads the directory once", async () => {
  const before = Deno.env.get("TURSO_DATABASE_URL");
  Deno.env.set("TURSO_DATABASE_URL", "file::memory:");
  const realFetch = globalThis.fetch;
  // Running on localhost, the list is filled in from the live site.
  globalThis.fetch = () => Promise.resolve(Response.json({ hosts: [] }));
  try {
    const { migrate, withDb } = await import("./db.ts");
    await migrate();
    const db = await withDb((c) => Promise.resolve(c));
    const { execute } = db;
    let queries = 0;
    db.execute = ((...args: Parameters<typeof execute>) => {
      queries++;
      return execute.apply(db, args);
    }) as typeof execute;
    await listCreateAccountHostOptions();
    assertEquals(queries > 0, true);
    queries = 0;
    await Promise.all(
      Array.from({ length: 50 }, () => listCreateAccountHostOptions()),
    );
    await listCreateAccountHostOptions({ query: "social" });
    assertEquals(queries, 0);
    db.execute = execute;
  } finally {
    globalThis.fetch = realFetch;
    if (before === undefined) Deno.env.delete("TURSO_DATABASE_URL");
    else Deno.env.set("TURSO_DATABASE_URL", before);
  }
});
