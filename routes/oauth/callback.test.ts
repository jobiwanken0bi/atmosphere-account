import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { CallbackResult } from "../../lib/oauth.ts";
import { readRememberedAccountsFromHeader } from "../../lib/remembered-accounts.ts";
import { WELCOME_PATH } from "../../lib/welcome.ts";
import { finishCallback, oauthCancellationRedirect } from "./callback.ts";

Deno.test("cancelled account creation returns to the canonical create page", () => {
  const href = oauthCancellationRedirect({
    returnTo: "/apps/tangled?review=compose",
    intent: "user",
    prompt: "create",
    capabilities: ["review"],
    action: "review",
    targetName: "Tangled",
  });
  const url = new URL(href, "https://atmosphereaccount.com");
  assertEquals(url.pathname, "/signin");
  assertEquals(url.searchParams.get("mode"), "create");
  assertEquals(url.searchParams.get("create_error"), "authorization_cancelled");
  assertEquals(url.searchParams.get("next"), "/apps/tangled?review=compose");
  assertEquals(url.searchParams.get("action"), "review");
  assertEquals(url.searchParams.get("intent"), "user");
  assertEquals(url.searchParams.get("name"), "Tangled");
  assertEquals(url.searchParams.getAll("capability"), ["review"]);
});

Deno.test("cancelled picker login returns with a visible safe error", () => {
  const href = oauthCancellationRedirect({
    returnTo:
      "/login/select?client_id=https%3A%2F%2Fapp.example%2Fclient.json&return_uri=https%3A%2F%2Fapp.example%2Fcallback&state=opaque#resume",
    continuation: "login_selection",
    capabilities: ["identity"],
    action: "account",
    handle: "alice.example",
  });
  const url = new URL(href, "https://login.atmosphereaccount.com");
  assertEquals(url.pathname, "/login/select");
  assertEquals(
    url.searchParams.get("client_id"),
    "https://app.example/client.json",
  );
  assertEquals(url.searchParams.get("state"), "opaque");
  assertEquals(url.searchParams.get("login_error"), "authorization_cancelled");
  assertEquals(url.hash, "#resume");
});

Deno.test("ordinary cancellation preserves action context on sign-in retry", () => {
  const href = oauthCancellationRedirect({
    returnTo: "/hosts/example.com/claim",
    intent: "project",
    capabilities: ["host", "media"],
    action: "host_claim",
    targetName: "Example Host",
    handle: "operator.example",
  });
  const url = new URL(href, "https://atmosphereaccount.com");
  assertEquals(url.pathname, "/signin");
  assertEquals(url.searchParams.get("permission"), "denied");
  assertEquals(url.searchParams.get("next"), "/hosts/example.com/claim");
  assertEquals(url.searchParams.get("action"), "host_claim");
  assertEquals(url.searchParams.get("intent"), "project");
  assertEquals(url.searchParams.get("name"), "Example Host");
  assertEquals(url.searchParams.get("handle"), "operator.example");
  assertEquals(url.searchParams.getAll("capability"), ["host", "media"]);
});

Deno.test("an account ID standing in for a handle isn't put in the form", () => {
  const href = oauthCancellationRedirect({
    returnTo: "/account",
    capabilities: ["identity"],
    action: "account",
    handle: "did:plc:aaaaccountdemoone",
  });
  const url = new URL(href, "https://atmosphereaccount.com");
  assertEquals(url.searchParams.get("permission"), "denied");
  assertEquals(url.searchParams.has("handle"), false);
});

Deno.test("OAuth callback failures do not disclose raw exception details", async () => {
  const source = await Deno.readTextFile(
    new URL("./callback.ts", import.meta.url),
  );
  assertEquals(source.includes("callback failed: ${message}"), false);
  assertEquals(source.includes('proxy failed:", err'), false);
});

const STATE = "s".repeat(32);

async function finish(overrides: Partial<CallbackResult>) {
  const did: string[] = [];
  const note = (name: string, value: unknown = undefined) => () => {
    did.push(name);
    return Promise.resolve(value);
  };
  const response = await finishCallback(
    {
      did: "did:plc:maya",
      handle: "maya.example",
      pdsUrl: "https://pds.example",
      grantedScope: "atproto",
      authorizationSufficient: true,
      scopeConflict: false,
      ...overrides,
    },
    new Request("https://atmosphereaccount.com/oauth/callback"),
    STATE,
    {
      observeAccountHost: note("note host"),
      getBskyProfile: note("read profile", {
        displayName: "Maya",
        avatar: { ref: { $link: `bafkrei${"a".repeat(52)}` } },
      }),
      getAppUser: note("read person", null),
      getEffectiveAccountType: note("read type", null),
      setAppUserType: note("save person"),
      updateAppUserProfile: note("save person"),
      createLoginSelectionIntent: note("pass choice on", "opaque-code"),
      createSession: note("log in", "sid.signature"),
      destroySession: note("end old login"),
    } as unknown as Parameters<typeof finishCallback>[3],
  );
  const cookies = response.headers.getSetCookie();
  return {
    did,
    cookies,
    location: response.headers.get("location"),
    saved: await readRememberedAccountsFromHeader(
      cookies.find((cookie) =>
        cookie.startsWith("atmo_accounts=") && !cookie.includes("Max-Age=0")
      )?.split(";")[0] ?? null,
    ),
    loggedIn: cookies.some((cookie) => cookie.startsWith("atmo_sid=")),
  };
}

Deno.test("choosing an account for an app leaves nothing but a saved account", async () => {
  const end = await finish({
    continuation: "login_selection",
    returnTo: `/login/select?${new URLSearchParams({
      client_id: "https://app.example/client.json",
      return_uri: "https://app.example/back",
      state: "opaque",
    })}`,
  });
  assertEquals(end.location, "/login/select?selection=opaque-code");
  assertEquals(end.saved.map(({ handle }) => handle), ["maya.example"]);
  assertEquals(end.saved[0].avatarCid, `bafkrei${"a".repeat(52)}`);
  // It was just looked up, so choosing it again today doesn't need to.
  assert(Date.now() / 1000 - end.saved[0].checkedAt! < 60);
  assertEquals(end.loggedIn, false);
  assertEquals(end.did, ["read profile", "note host", "pass choice on"]);
});

Deno.test("creating an account to use in apps ends on the welcome page", async () => {
  const end = await finish({ mode: "create", returnTo: WELCOME_PATH });
  assertEquals(end.location, "/welcome");
  assertEquals(end.saved.map(({ handle }) => handle), ["maya.example"]);
  assertEquals(end.loggedIn, false);
  assertEquals(end.did, ["read profile", "note host"]);
});

Deno.test("someone claiming a host is logged in, even with a new account", async () => {
  for (const mode of [undefined, "create"] as const) {
    const end = await finish({
      mode,
      action: "host_claim",
      returnTo: "/hosts/pds.example/claim",
    });
    assertEquals(end.location, "/hosts/pds.example/claim");
    assertEquals(end.loggedIn, true);
    assertEquals(end.did[0], "log in");
    assertEquals(end.did.slice(-2), ["save person", "end old login"]);
  }
});

Deno.test("coming back always clears the one-time cookie for that login", async () => {
  for (const returnTo of [WELCOME_PATH, "/account"]) {
    const { cookies } = await finish({ mode: "create", returnTo });
    assertEquals(
      cookies.some((cookie) =>
        cookie.includes(`atmo_oauth_${STATE}=;`) && cookie.includes("Max-Age=0")
      ),
      true,
    );
  }
});
