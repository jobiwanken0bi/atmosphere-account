import {
  addRememberedAccountCookie,
  legacyHostOnlyRememberedAccountsClearCookieForTest,
  readRememberedAccountsFromHeader,
  refreshRememberedAccountCookies,
  rememberedAccountsCookieDomainForTest,
  rememberedAccountsCookieFlagsForTest,
} from "./remembered-accounts.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`Expected ${e}, got ${a}`);
}

Deno.test("remembered accounts cookie domain spans the site and login subdomain in production", () => {
  assertEquals(
    rememberedAccountsCookieDomainForTest(
      "https://atmosphereaccount.com",
      "https://login.atmosphereaccount.com",
      false,
    ),
    "atmosphereaccount.com",
  );
  assertEquals(
    rememberedAccountsCookieFlagsForTest(3600, {
      site: "https://atmosphereaccount.com",
      login: "https://login.atmosphereaccount.com",
      dev: false,
    }),
    [
      "Path=/",
      "Max-Age=3600",
      "HttpOnly",
      "SameSite=Lax",
      "Domain=atmosphereaccount.com",
      "Secure",
    ],
  );
});

Deno.test("remembered accounts clear legacy host-only cookie when sharing domain cookie", () => {
  const legacyClear = legacyHostOnlyRememberedAccountsClearCookieForTest({
    site: "https://atmosphereaccount.com",
    login: "https://login.atmosphereaccount.com",
    dev: false,
  });

  assertEquals(
    legacyClear,
    "atmo_accounts=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure",
  );
});

Deno.test("remembered accounts cookie stays host-only for dev and unrelated domains", () => {
  assertEquals(
    rememberedAccountsCookieDomainForTest(
      "http://127.0.0.1:5173",
      "http://127.0.0.1:5173",
      true,
    ),
    null,
  );
  assertEquals(
    rememberedAccountsCookieDomainForTest(
      "https://atmosphereaccount.com",
      "https://login.example.net",
      false,
    ),
    null,
  );
});

Deno.test("remembered account cookies roundtrip signed account hints", async () => {
  const cookie = await addRememberedAccountCookie([], {
    did: "did:plc:account",
    handle: "account.example.com",
    pdsUrl: "https://pds.example.com",
  });
  const accounts = await readRememberedAccountsFromHeader(cookie);

  assertEquals(accounts, [
    {
      did: "did:plc:account",
      handle: "account.example.com",
      pdsUrl: "https://pds.example.com",
    },
  ]);
});

Deno.test("remembered account reader merges duplicate scoped cookies", async () => {
  const first = await addRememberedAccountCookie([], {
    did: "did:plc:one",
    handle: "one.example.com",
    pdsUrl: "https://pds.one.example.com",
  });
  const second = await addRememberedAccountCookie([], {
    did: "did:plc:two",
    handle: "two.example.com",
    pdsUrl: "https://pds.two.example.com",
  });

  const accounts = await readRememberedAccountsFromHeader(
    `${cookiePair(first)}; ${cookiePair(second)}`,
  );

  assertEquals(accounts, [
    {
      did: "did:plc:one",
      handle: "one.example.com",
      pdsUrl: "https://pds.one.example.com",
    },
    {
      did: "did:plc:two",
      handle: "two.example.com",
      pdsUrl: "https://pds.two.example.com",
    },
  ]);
});

Deno.test("remembered account refresh preserves accounts while upgrading cookie scope", async () => {
  const accounts = [
    {
      did: "did:plc:one",
      handle: "one.example.com",
      pdsUrl: "https://pds.one.example.com",
    },
    {
      did: "did:plc:two",
      handle: "two.example.com",
      pdsUrl: null,
    },
  ];
  const cookies = await refreshRememberedAccountCookies(accounts);

  assertEquals(cookies.length >= 1, true);
  assertEquals(
    await readRememberedAccountsFromHeader(cookiePair(cookies.at(-1)!)),
    accounts,
  );
});

function cookiePair(setCookie: string): string {
  return setCookie.split(";")[0];
}

Deno.test("a saved account keeps its picture, and only a real one", async () => {
  const avatarCid =
    "bafkreibvq4b7hx2z5x3zq3m5c4p6w8y2n9d7f5g3h1j6k4l2m8n9p7q5r3";
  const cookie = await addRememberedAccountCookie([], {
    did: "did:plc:one",
    handle: "one.example",
    avatarCid,
  });
  const [saved] = await readRememberedAccountsFromHeader(cookie.split(";")[0]);
  assertEquals(saved.avatarCid, avatarCid);
  const other = await addRememberedAccountCookie([], {
    did: "did:plc:one",
    handle: "one.example",
    avatarCid: "../../evil",
  });
  const [plain] = await readRememberedAccountsFromHeader(other.split(";")[0]);
  assertEquals("avatarCid" in plain, false);
});

Deno.test("long handles never grow the cookie past what browsers keep", async () => {
  const accounts = Array.from({ length: 8 }, (_, i) => ({
    did: `did:plc:${String(i).repeat(24)}`,
    handle: `${"a".repeat(60)}.${"b".repeat(60)}.${"c".repeat(60)}.example${i}`,
    pdsUrl: `https://pds-${i}.example.com`,
    avatarCid: `bafkrei${String(i).repeat(52)}`,
  }));
  const cookie = await addRememberedAccountCookie(
    accounts.slice(1),
    accounts[0],
  );
  const pair = cookie.split(";")[0];
  if (pair.length > 4_000) throw new Error(`cookie is ${pair.length} bytes`);
  const saved = await readRememberedAccountsFromHeader(pair);
  // The one just used is always there.
  assertEquals(saved[0].handle, accounts[0].handle);
  if (saved.length < 6) throw new Error(`only ${saved.length} accounts kept`);
});
