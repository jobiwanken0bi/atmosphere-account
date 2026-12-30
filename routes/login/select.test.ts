import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import type { State } from "../../utils.ts";
import {
  getPickerAccounts,
  handler,
  pickerCancelHref,
  pickerNotice,
  pickerSelectionPath,
} from "./select.tsx";
import {
  addRememberedAccountCookie,
  readRememberedAccountsFromHeader,
} from "../../lib/remembered-accounts.ts";
import {
  createLoginSelectionIntent,
  readLoginSelectionIntent,
} from "../../lib/login-selection-intent.ts";
import { withEnv } from "../../lib/test-env.ts";

const request = {
  clientId: "https://app.example/client.json",
  returnUri: "https://app.example/callback",
  state: "state-value",
  scope: null,
};

function state(input: Partial<State> = {}): State {
  return {
    locale: "en",
    user: null,
    accountType: null,
    accountHost: null,
    rememberedAccounts: [],
    ...input,
  };
}

/** What the picker answers, without a server or a database. */
async function open(
  search: string,
  from: Partial<State> = {},
  headers: HeadersInit = {},
) {
  const url = new URL(`https://login.atmosphereaccount.com/login/select`);
  url.search = search;
  const get = handler.GET as unknown as (
    ctx: { req: Request; url: URL; state: State },
  ) => Promise<Response>;
  return await get({
    req: new Request(url, { headers }),
    url,
    state: state(from),
  });
}

const remembered = [{
  did: "did:plc:two",
  handle: "two.example",
  pdsUrl: "https://pds.two.example",
}];

Deno.test("the picker offers what this browser saved, not who is logged in to our site", () => {
  assertEquals(
    getPickerAccounts(state({
      user: { did: "did:plc:one", handle: "one.example" },
      rememberedAccounts: remembered,
    })),
    remembered,
  );
  assertEquals(getPickerAccounts(state()), []);
});

Deno.test("each account's link carries the request and the account, and shows neither", async () => {
  const path = await pickerSelectionPath(request, "did:plc:one");
  const url = new URL(path, "https://login.atmosphereaccount.com");
  assertEquals(url.pathname, "/login/select");
  assertEquals([...url.searchParams.keys()], ["selection"]);
  assertEquals(path.includes("app.example"), false);
  assertEquals(path.includes("did"), false);
  const read = await readLoginSelectionIntent(
    url.searchParams.get("selection")!,
  );
  assertEquals(read, { request, did: "did:plc:one", expired: false });
});

Deno.test("a choice left open too long goes back to choosing, not to a dead end", async () => {
  const old = await createLoginSelectionIntent(
    request,
    "did:plc:two",
    Date.now() - 24 * 60 * 60_000,
  );
  const response = await open(`?selection=${encodeURIComponent(old)}`, {
    rememberedAccounts: remembered,
  });
  assertEquals(response.status, 303);
  const next = new URL(
    response.headers.get("location")!,
    "https://login.atmosphereaccount.com",
  );
  assertEquals(next.pathname, "/login/select");
  assertEquals(next.searchParams.get("client_id"), request.clientId);
  assertEquals(next.searchParams.get("return_uri"), request.returnUri);
  assertEquals(next.searchParams.get("state"), request.state);
  assertEquals(next.searchParams.get("login_error"), "choice_expired");
});

Deno.test("opening the picker saves its accounts under our new secret", async () => {
  await withEnv({
    ATMOSPHERE_DB_BACKEND: "turso",
    TURSO_DATABASE_URL: "file::memory:",
    SESSION_SECRET: "old",
  }, async () => {
    const search = `?${new URLSearchParams({
      client_id: "http://127.0.0.1:3000/client.json",
      return_uri: "http://127.0.0.1:3000/callback",
      state: "a",
    })}`;
    const show = (cookie: string) =>
      open(search, { rememberedAccounts: remembered }, { cookie });
    const pair = (cookie: string) => cookie.split(";")[0];
    const old = pair(await addRememberedAccountCookie([], remembered[0]));
    let next = "";
    Deno.env.set("SESSION_SECRET", "new");
    await withEnv({ SESSION_SECRET_PREVIOUS: "old" }, async () => {
      const response = await show(old);
      assertEquals(response.status, 200);
      next = pair(response.headers.getSetCookie().at(-1)!);
    });
    assertEquals(await readRememberedAccountsFromHeader(next), remembered);
    assertEquals((await show(next)).headers.getSetCookie(), []);
  });
});

Deno.test("an app can open the picker on creating an account", async () => {
  const app = {
    client_id: "http://127.0.0.1:3000/client.json",
    return_uri: "http://127.0.0.1:3000/callback",
    state: "a",
  };
  const show = (more: Record<string, string>) =>
    open(`?${new URLSearchParams({ ...app, ...more })}`, {
      rememberedAccounts: remembered,
    });
  await withEnv({
    ATMOSPHERE_DB_BACKEND: "turso",
    TURSO_DATABASE_URL: "file::memory:",
  }, async () => {
    const ways: Record<string, string>[] = [{}, { signup: "host" }];
    for (const how of ways) {
      const response = await show({ ...how, prompt: "create" });
      assertEquals(response.status, 303);
      const next = new URL(
        response.headers.get("location")!,
        "https://login.atmosphereaccount.com",
      );
      assertEquals(next.pathname, "/signin");
      assertEquals(next.searchParams.get("mode"), "create");
      assertEquals(next.searchParams.get("continuation"), "login_selection");
      // Without the prompt, or "Log In" would only lead back here.
      assertEquals(
        next.searchParams.get("next"),
        `/login/select?${new URLSearchParams({ ...app, ...how })}`,
      );
    }
    const other = await show({ prompt: "login" });
    assertStringIncludes(await other.text(), "Choose an Account");

    // An app that's set up wrong says so here, as it does without the prompt.
    const wrong = await show({
      prompt: "create",
      client_id: "https://unknown.example.com/client.json",
    });
    assertEquals(wrong.status, 403);
    assertStringIncludes(await wrong.text(), "isn’t registered");
    const typo = await show({ prompt: "create", signup: "yes" });
    assertEquals(typo.status, 400);
    assertStringIncludes(await typo.text(), "signup can only be host");
  });
});

Deno.test("a link only works in a browser that has the account", async () => {
  const link = await createLoginSelectionIntent(request, "did:plc:someone");
  const response = await open(`?selection=${encodeURIComponent(link)}`, {
    rememberedAccounts: remembered,
  });
  assertEquals(response.status, 303);
  const location = response.headers.get("location")!;
  assertStringIncludes(location, "login_error=account_missing");
  assertEquals(location.includes("selection_token"), false);
  assertEquals(location.startsWith("/login/select?"), true);
});

Deno.test("a link nobody could have been given gets a page, not a login", async () => {
  const response = await open("?selection=made-up", {
    rememberedAccounts: remembered,
  });
  assertEquals(response.status, 403);
  assertEquals(response.headers.get("location"), null);
  assertStringIncludes(await response.text(), "This Login Has Expired");
});

Deno.test("an app's mistake is explained to its developer, in a page like the rest", async () => {
  const response = await open("?return_uri=https%3A%2F%2Fapp.example&state=a");
  const html = await response.text();
  assertEquals(response.status, 400);
  assertStringIncludes(html, "This App’s Login Isn’t Working");
  assertStringIncludes(html, "missing client_id");
  assertStringIncludes(response.headers.get("content-type")!, "text/html");
  assertEquals(response.headers.get("cache-control"), "no-store");
});

Deno.test("a whole school can log in at once from one address", async () => {
  for (const [search, people] of [["", 600], ["?selection=no", 300]] as const) {
    let served = 0;
    while ((await open(search)).status !== 429) served++;
    // The tests above took a few, and a few come back along the way.
    assert(served > people * 0.9, `only ${served} served`);
  }
});

Deno.test("canceling returns only to the app's own callback", () => {
  const returnUri = "https://app.example/callback?existing=1#done";
  const url = new URL(
    pickerCancelHref(
      request.clientId,
      { ...request, returnUri },
      new URL(returnUri),
    ),
  );
  assertEquals(url.origin, "https://app.example");
  assertEquals(url.pathname, "/callback");
  assertEquals(url.searchParams.get("existing"), "1");
  assertEquals(url.searchParams.get("error"), "access_denied");
  assertEquals(url.searchParams.get("client_id"), request.clientId);
  assertEquals(url.searchParams.get("state"), "state-value");
  assertEquals(url.hash, "#done");
});

Deno.test("every problem says what to do, and only known ones are shown", () => {
  for (
    const problem of [
      "authorization_cancelled",
      "authorization_failed",
      "handle_not_found",
      "host_unavailable",
      "choice_expired",
      "account_missing",
    ]
  ) assert(pickerNotice(problem)?.message, problem);
  assertEquals(pickerNotice("<b>anything else</b>"), null);
  assertEquals(pickerNotice(null), null);
  // Being called off isn't an error.
  assertEquals(pickerNotice("authorization_cancelled")?.bad, undefined);
  assertEquals(pickerNotice("handle_not_found")?.aboutHandle, true);
});

Deno.test("failures never repeat what went wrong inside", async () => {
  const source = await Deno.readTextFile(
    new URL("./select.tsx", import.meta.url),
  );
  assertEquals(source.includes("String(err"), false);
  assertEquals(source.includes("error.stack"), false);
});
