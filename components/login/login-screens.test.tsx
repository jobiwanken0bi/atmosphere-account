import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import AccountPicker, {
  type LoginAppView,
  type PickerView,
} from "./AccountPicker.tsx";
import HostChooser from "./HostChooser.tsx";
import {
  loginHandoffResponse,
  loginMessageResponse,
  renderLoginPage,
} from "./LoginPage.tsx";
import { LOGIN_STYLES } from "./styles.ts";

const app: LoginAppView = {
  name: "Field Notes",
  site: "fieldnotes.example",
  logoUrl: "https://cdn.bsky.app/img/avatar_thumbnail/did:plc:app/logo",
  status: "trusted",
};
const path =
  "/login/select?client_id=https%3A%2F%2Ffieldnotes.example&state=one";
const account = (handle: string, pdsUrl: string | null) => ({
  did: `did:plc:${handle.length}`,
  handle,
  pdsUrl,
  href: "/login/select?selection=opaque",
});
const picker = (view: Partial<PickerView> = {}) =>
  renderToString(
    <AccountPicker
      app={app}
      path={path}
      cancelHref="https://fieldnotes.example/cb?error=access_denied"
      accounts={[]}
      available
      {...view}
    />,
  );
const saved = [account("example.com", "https://shimeji.host.bsky.network")];

Deno.test("a login screen brings everything it needs but one script", async () => {
  const response = await renderLoginPage(
    <AccountPicker
      app={app}
      path={path}
      cancelHref="#"
      accounts={saved}
      available
    />,
  );
  const html = await response.text();
  assert(html.startsWith("<!DOCTYPE html><html"));
  assertEquals(html.match(/<script /g)?.length, 1);
  assertStringIncludes(html, 'src="/assets/login.js?__frsh_c=');
  assertEquals(html.includes('rel="stylesheet"'), false);
  assertEquals(html.includes("dm-sans"), false);
  assertEquals(html.includes("speculationrules"), false);
  assertEquals(html.includes("sky-photo"), false);
});

Deno.test("only the page's own styles and our own scripts can run on it", async () => {
  const response = await renderLoginPage(<p>Hello</p>);
  const policy = response.headers.get("content-security-policy")!;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(LOGIN_STYLES),
  );
  const hash = btoa(String.fromCharCode(...new Uint8Array(digest)));
  assertStringIncludes(policy, `style-src 'sha256-${hash}'`);
  assertStringIncludes(policy, "script-src 'self';");
  assertStringIncludes(policy, "default-src 'none'");
  assertStringIncludes(policy, "frame-ancestors 'none'");
  assertEquals(policy.includes("unsafe"), false);
  assertEquals(response.headers.get("cache-control"), "no-store");
  assertEquals(response.headers.get("referrer-policy"), "no-referrer");
  // Nothing on it may need more than that allows.
  const html = picker({ accounts: saved }) + picker();
  assertEquals(/ style="| on[a-z]+="|javascript:/.test(html), false);
});

Deno.test("a saved account shows its host, with its logo on the corner", () => {
  const html = picker({ accounts: saved });
  assertStringIncludes(html, "Choose an Account");
  assertStringIncludes(html, ">Bluesky</span>");
  assertStringIncludes(
    html,
    'class="badge" src="/atmosphere-app-icons/bluesky.jpg',
  );
  assertEquals(html.includes("shimeji"), false);
  assertStringIncludes(html, 'href="/login/select?selection=opaque"');
  assertStringIncludes(html, "Returning to Field Notes…");
  for (
    const [elsewhere, shown] of [
      ["https://pds.example.com", "pds.example.com"],
      ["https://bsky.network.example.com", "bsky.network.example.com"],
      [null, "Saved in this browser"],
      ["bsky.social", "Saved in this browser"],
      ["https://bsky.social@other.example", "Saved in this browser"],
      ["http://bsky.social", "Saved in this browser"],
    ] as const
  ) {
    const other = picker({
      accounts: [account("alice.bsky.social", elsewhere)],
    });
    assertEquals(other.includes(">Bluesky<"), false, String(elsewhere));
    assertEquals(other.includes('class="badge"'), false, String(elsewhere));
    assertStringIncludes(other, `<span data-busy-label>${shown}</span>`);
  }
});

Deno.test("an app nobody has reviewed is known by its address", () => {
  const html = picker({
    app: {
      name: "Bluesky Official",
      site: "not-bluesky.example",
      logoUrl: null,
      status: "unverified",
    },
  });
  const heading = html.slice(html.indexOf("<header"), html.indexOf("</header"));
  assertStringIncludes(heading, "not-bluesky.example");
  assertEquals(heading.includes("Bluesky Official"), false);
  assertStringIncludes(html, "We haven’t reviewed this app");
  assertEquals(picker().includes("We haven’t reviewed this app"), false);
  assertStringIncludes(picker(), "Reviewed by Atmosphere");
});

Deno.test("typing a handle works without the script and keeps the app's request", () => {
  const html = picker({ handle: "alice.example" });
  assertStringIncludes(html, 'method="post" action="/oauth/login"');
  assertStringIncludes(
    html,
    `name="next" value="${path.replaceAll("&", "&amp;")}"`,
  );
  assertStringIncludes(html, 'name="continuation" value="login_selection"');
  assertStringIncludes(html, 'name="capability" value="identity"');
  assertStringIncludes(html, 'value="alice.example"');
  assertStringIncludes(html, '<label for="handle">Handle</label>');
  assertStringIncludes(html, 'spellcheck="false"');
  const create = html.match(/href="(\/signin\?[^"]+)"/)![1]
    .replaceAll("&amp;", "&");
  const search = new URL(create, "https://login.example").searchParams;
  assertEquals(search.get("mode"), "create");
  assertEquals(search.get("next"), path);
  assertEquals(search.get("continuation"), "login_selection");
});

Deno.test("a handle that wasn't found is explained beside it", () => {
  const html = picker({
    accounts: saved,
    entryOpen: true,
    handle: "alcie.example",
    notice: { message: "We couldn’t find it.", bad: true, aboutHandle: true },
  });
  assertStringIncludes(html, "<details open");
  assertStringIncludes(html, 'aria-invalid="true"');
  assertStringIncludes(html, 'aria-describedby="handle-wrong handle-hint"');
  assertEquals(html.match(/We couldn’t find it\./g)?.length, 1);
});

Deno.test("removing an account comes back to the same request", () => {
  const html = picker({ accounts: saved, editing: true });
  assertStringIncludes(html, 'action="/oauth/forget"');
  assertStringIncludes(html, 'aria-label="Remove example.com from');
  assertStringIncludes(
    html,
    `value="${path.replaceAll("&", "&amp;")}&amp;edit=1"`,
  );
  // With none left there's nothing to manage, so it's back to logging in.
  assertStringIncludes(picker({ editing: true }), "Continue");
});

Deno.test("managing accounts leads to each one's connected apps", () => {
  const accounts = [...saved, account("me.example", "https://pds.me.example")];
  const html = picker({ accounts, editing: true });
  const links: string[] = html.match(/<a class="apps"[^]*?<\/a>/g) ?? [];
  // The second host is one nobody has checked, so there's nowhere to send them.
  assertEquals(links.length, 1);
  assertStringIncludes(links[0], 'href="https://bsky.social/account"');
  // Following it mustn't lose the login they're in the middle of.
  assertStringIncludes(links[0], 'target="_blank" rel="noopener noreferrer"');
  assertStringIncludes(links[0], "for example.com at Bluesky, in a new tab");
  assertEquals(picker({ accounts }).includes("Connected Apps"), false);
});

Deno.test("new accounts can be made at open hosts first", () => {
  const host = (name: string, signupStatus: "open" | "invite_required") => ({
    name,
    host: `${name.toLowerCase()}.example`,
    href: "#",
    signupHref: `/oauth/create?host=${name.toLowerCase()}.example`,
    description: `${name} is a host.`,
    location: "Canada",
    avatarUrl: "/atmosphere-app-icons/one.png",
    signupStatus,
    oauthAccountCreation: true,
    statusLabel: "",
    recommended: false,
    recommendationLabel: null,
  });
  const hosts = [
    host("Guarded", "invite_required"),
    ...["One", "Two", "Three", "Four", "Five", "Six", "Seven"].map((name) =>
      host(name, "open")
    ),
  ];
  const view = {
    app,
    path,
    cancelHref: "#",
    searchPath: "/api/login/account-hosts?",
    retryHref: "/signin?mode=create",
  };
  const html = renderToString(<HostChooser {...view} hosts={hosts} />);
  assert(html.indexOf("Seven") < html.indexOf("Invite Only"));
  assert(html.indexOf("Invite Only") < html.indexOf("Guarded is a host."));
  assertStringIncludes(html, "Show 1 More");
  assertStringIncludes(html, 'data-words="one one.example one is a host. ');
  assertStringIncludes(html, 'href="/oauth/create?host=one.example"');
  const none = renderToString(
    <HostChooser {...view} hosts={[]} unavailable />,
  );
  assertStringIncludes(none, "couldn’t be loaded");
  assertStringIncludes(none, 'href="/signin?mode=create"');
});

Deno.test("a form sent without the script still reaches the host", async () => {
  const destination = "https://host.example/authorize?a=1&b=%22%3E%3Cb%3E";
  const response = await loginHandoffResponse(destination, {
    "set-cookie": "flow=one",
  });
  const html = await response.text();
  const written = destination.replaceAll("&", "&amp;");
  assertEquals(response.status, 200);
  assertEquals(response.headers.get("set-cookie"), "flow=one");
  assertStringIncludes(
    html,
    `<meta http-equiv="refresh" content="0;url=${written}"`,
  );
  assertStringIncludes(html, `href="${written}"`);
});

Deno.test("dead ends keep their status and say what to do", async () => {
  const response = await loginMessageResponse(
    { title: "Too Many Attempts", message: "Wait a minute, then try again." },
    429,
    { "retry-after": "60" },
  );
  assertEquals(response.status, 429);
  assertEquals(response.headers.get("retry-after"), "60");
  assertStringIncludes(await response.text(), "Wait a minute");
});
