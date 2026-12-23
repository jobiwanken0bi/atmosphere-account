import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import type {
  AccountHost,
  AccountHostClaimRecovery,
} from "../../lib/account-hosts.ts";
import { ManageLists, manageLoginHref } from "./index.tsx";

const USER = { did: "did:plc:alice", handle: "alice.example" };
const HOST = {
  host: "pds.example.social",
  displayName: "Example PDS",
  avatarUrl: null,
  verificationStatus: "claimed",
  matchPatterns: [],
} as unknown as AccountHost;

const DAY = 24 * 60 * 60 * 1000;
const day = (ms: number) =>
  new Intl.DateTimeFormat("en", { month: "long", day: "numeric" }).format(ms);

function takeover(
  overrides: Partial<AccountHostClaimRecovery>,
): AccountHostClaimRecovery {
  return {
    id: "recovery",
    host: "pds.example.social",
    requesterDid: "did:plc:mallory",
    eligibleAt: Date.now() + DAY,
    expiresAt: Date.now() + 5 * DAY,
    ...overrides,
  } as AccountHostClaimRecovery;
}

function manage(props: Partial<Parameters<typeof ManageLists>[0]> = {}) {
  return renderToString(
    <ManageLists
      user={USER}
      pictureUrl={null}
      hosts={[]}
      appName={null}
      takeovers={[]}
      hostedBy={null}
      {...props}
    />,
  );
}

Deno.test("someone who runs nothing sees two ways to start and a way out", () => {
  const html = manage({
    hostedBy: { name: "Bluesky", settingsUrl: "https://bsky.social/account" },
  });
  assertStringIncludes(html, "doesn’t run anything here yet.");
  assertStringIncludes(html, "Claim Your Host");
  assertStringIncludes(html, 'href="/hosts/claim"');
  assertStringIncludes(html, 'href="/account/developer/apps"');
  assertStringIncludes(html, "Use Another Account");
  assertStringIncludes(html, 'action="/oauth/logout"');
  assertStringIncludes(
    html,
    'action="/oauth/logout?everywhere=did%3Aplc%3Aalice"',
  );
  assertStringIncludes(html, "Your apps stay logged in.");
  assertStringIncludes(html, 'href="https://bsky.social/account"');
  assertStringIncludes(html, "Manage Connected Apps");
  assertStringIncludes(html, "Opens your account at Bluesky.");
  assertEquals(html.includes("looks after your password"), false);
});

Deno.test("a host with no account page we know of is still named", () => {
  const html = manage({
    hostedBy: { name: "you.example", settingsUrl: null },
  });
  assertStringIncludes(html, "you.example looks after your password");
  assertEquals(html.includes("Manage Connected Apps"), false);
});

Deno.test("each host opens straight to its settings", () => {
  const html = manage({ hosts: [HOST], appName: "Field Notes" });
  assertStringIncludes(html, 'href="/hosts/pds.example.social/manage"');
  assertStringIncludes(html, "Claim Another Host");
  assertStringIncludes(html, "Field Notes");
  assertEquals(html.includes("run anything here yet"), false);
});

Deno.test("a manager hears about a takeover in time to stop it", () => {
  const html = manage({ hosts: [HOST], takeovers: [takeover({})] });
  assertStringIncludes(html, 'href="/hosts/pds.example.social/claim"');
  assertStringIncludes(
    html,
    `Verify it with DNS by ${day(Date.now() + DAY)} to keep it.`,
  );
  // Once the wait is over, the date would be in the past.
  assertStringIncludes(
    manage({
      hosts: [HOST],
      takeovers: [takeover({ eligibleAt: Date.now() - DAY })],
    }),
    "Someone else can take this host over now.",
  );
});

Deno.test("someone waiting to take over knows when to come back", () => {
  const html = manage({
    takeovers: [takeover({ requesterDid: USER.did })],
  });
  assertStringIncludes(html, `In review until ${day(Date.now() + DAY)}.`);
  assertStringIncludes(
    manage({
      takeovers: [
        takeover({ requesterDid: USER.did, eligibleAt: Date.now() - DAY }),
      ],
    }),
    `Finish by ${day(Date.now() + 5 * DAY)}.`,
  );
  assertEquals(html.includes("run anything here yet"), false);
});

Deno.test("nothing on the page is about editing a profile", () => {
  const html = manage({ hosts: [HOST], appName: "Field Notes" });
  for (
    const gone of [
      "Edit Profile",
      "Open Profiles In",
      "Technical Details",
      "/oauth/switch",
    ]
  ) assertEquals(html.includes(gone), false, gone);
});

Deno.test("logged out, Manage asks for a login and comes back", () => {
  const url = new URL(manageLoginHref("@Alice.Example"), "https://a.example");
  assertEquals(url.pathname, "/signin");
  assertEquals(url.searchParams.get("next"), "/account");
  assertEquals(url.searchParams.get("handle"), "alice.example");
  assertEquals(manageLoginHref("not a handle").includes("handle="), false);
});

Deno.test("a lookup that failed is never told as running nothing", () => {
  const html = manage({ incomplete: true });
  assertStringIncludes(html, "We couldn’t load everything you run.");
  assertEquals(html.includes("run anything here yet"), false);
});
