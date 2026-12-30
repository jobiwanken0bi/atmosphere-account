import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { DatabaseSync } from "node:sqlite";
import { docsExamplesModule } from "../scripts/build-docs-examples.ts";
import {
  docsPageMarkdown,
  llmsFullText,
  llmsText,
  prefersMarkdown,
} from "./docs-markdown.ts";
import { LOGIN_SDK_RELEASE } from "./atmosphere-login-release.ts";
import { agentPrompt } from "./docs-login-pages.ts";
import {
  buildDocsPages,
  docsHref,
  type DocsPage,
  MOVED_DOCS,
} from "./platform-docs.ts";

const SITE = "https://atmosphereaccount.com";
const LOGIN = "https://login.atmosphereaccount.com";
const pages = buildDocsPages({ site: SITE, login: LOGIN });
const everything = JSON.stringify(pages);
const read = (path: string) =>
  Deno.readTextFile(new URL(path, import.meta.url));

function page(slug: string): DocsPage {
  const found = pages.find((one) => one.slug === slug);
  if (!found) throw new Error(`${slug} docs page missing`);
  return found;
}

Deno.test("registering an app starts in Developer settings, with no listing needed", () => {
  assertEquals(
    page("register-app").primaryCta?.href,
    "/account/developer/apps",
  );
  assertStringIncludes(
    JSON.stringify(page("register-app")),
    "doesn’t need a listing anywhere",
  );
  assertStringIncludes(JSON.stringify(page("overview")), "https://atstore.fyi");
});

Deno.test("the registration guide uses the words on the settings page", async () => {
  const settings = await read("../routes/account/developer/apps.tsx");
  const guide = JSON.stringify(page("register-app"));
  for (
    const label of [
      "App Name",
      "Homepage",
      "Logo URL",
      "Client ID",
      "Exact Return URLs",
      "Preferred Account Host",
    ]
  ) {
    assertStringIncludes(settings, `>${label}</label>`);
    assertStringIncludes(guide, `**${label}**`);
  }
});

Deno.test("people see in the picker what the docs say they will", async () => {
  const picker = await read("../components/login/AccountPicker.tsx");
  const guide = JSON.stringify(page("register-app"));
  for (const words of ["We haven’t reviewed this app", "In development"]) {
    assertStringIncludes(picker, words);
    assertStringIncludes(guide, words);
  }
});

Deno.test("troubleshooting covers what the helper and the picker can say", async () => {
  const guide = JSON.stringify(page("troubleshooting"));
  const helper = await read("../static/atmosphere-login-server.js");
  const codes = new Set(
    [...helper.matchAll(/(?:fail|refuse|no)\(\s*"([a-z_]+)"/g)]
      .map(([, code]) => code),
  );
  assertEquals(codes.size, 11);
  for (const code of codes) assertStringIncludes(guide, `\`${code}\``);

  const picker = await read("./atmosphere-login.ts");
  for (
    const message of [
      "this client_id isn’t registered",
      "return_uri isn’t one of the addresses in this client_id",
      "return_uri must exactly match an allowed return URI for this registered app",
      "missing client_id",
      "missing return_uri",
      "missing state",
    ]
  ) {
    assertStringIncludes(picker, `"${message}"`);
    assertStringIncludes(guide, `\`${message}\``);
  }
});

Deno.test("every copy of our files is pinned, and comes with a way to check it", () => {
  const { version, integrity } = LOGIN_SDK_RELEASE;
  const code = pages.flatMap(({ sections }) => sections)
    .flatMap(({ blocks }) => blocks)
    .flatMap((block) => block.type === "code" ? [block.code] : []).join("\n");

  const tags = code.match(/<script[^>]*>/gi)!;
  assert(tags.length >= 4);
  for (const tag of tags) {
    assertStringIncludes(tag, `/sdk/${version}/atmosphere-login.js"`);
    assertStringIncludes(tag, `"${integrity["atmosphere-login.js"]}"`);
    assert(/crossorigin="anonymous"/i.test(tag), tag);
    // Next's own <Script> doesn't hold up the page either.
    assert(/\basync\b/.test(tag) || tag.startsWith("<Script"), tag);
  }

  const hash = integrity["atmosphere-login-server.js"].replace("sha384-", "");
  const downloads = code.match(/curl -o .*atmosphere-login-server\.js/g)!;
  assert(downloads.length >= 2);
  assertEquals(code.split(`grep -xF '${hash}'`).length - 1, downloads.length);
});

Deno.test("the shared store in the guide accepts each login once", async () => {
  const [table, use] = ["create table used_logins", "insert into used_logins"]
    .map((words) =>
      page("atmosphere-login").sections.flatMap(({ blocks }) => blocks)
        .flatMap((block) => block.type === "code" ? [block.code] : [])
        .find((code) => code.includes(words))!
    );
  // Close enough to Postgres for these.
  using db = new DatabaseSync(":memory:");
  db.function("to_timestamp", (sec) => sec);
  db.exec(table.split("\n\n")[0]);
  const sql = (parts: string[], ...values: string[]) =>
    db.prepare(parts.join("?")).all(...values);
  const { consume } = new Function(
    "sql",
    "createAtmosphereLogin",
    `const clientId = "", returnUri = ""; ${use}; return picker;`,
  )(sql, (options: { replayStore: unknown }) => options.replayStore);
  assertEquals(await consume("one", 0), true);
  assertEquals(await consume("one", 0), false);
  assertEquals(await consume("two", 0), true);
});

Deno.test("the guide to new accounts asks the host they chose for one", async () => {
  const code = page("create-account").sections
    .flatMap(({ blocks }) => blocks)
    .flatMap((block) => block.type === "code" ? [block.code] : [])
    .find((one) => one.includes("// GET /signup"))!;
  let answer: Record<string, unknown> = {};
  let signsUp: unknown;
  const { signup, loginCallback } = new Function(
    "createAtmosphereLogin",
    "oauth",
    "redirect",
    "backToLogin",
    `const clientId = "", returnUri = "", state = "ours";
    ${code}
    return { signup, loginCallback };`,
  )(
    (options: Record<string, unknown>) => {
      signsUp = options.signup;
      return {
        start: (how: unknown) => ({ url: how, cookie: "new" }),
        finish: () => answer,
      };
    },
    { authorize: (...asked: unknown[]) => asked },
    (...to: unknown[]) => to,
    (cookie: unknown) => ["back", cookie],
  );
  assertEquals(signsUp, true);
  assertEquals(signup(), [{ create: true }, "new"]);
  const come = (back: Record<string, unknown>) => {
    answer = {
      ok: true,
      account: null,
      signupHost: null,
      cookie: "c",
      ...back,
    };
    return loginCallback();
  };
  assertEquals(await come({ signupHost: "https://host.example" }), [
    ["https://host.example", { state: "ours", prompt: "create" }],
    "c",
  ]);
  assertEquals(await come({ account: { did: "did:plc:alice" } }), [
    ["did:plc:alice", { state: "ours" }],
    "c",
  ]);
  assertEquals(await come({ ok: false }), ["back", "c"]);
});

Deno.test("the guide to staying logged in shows a client hosts will trust", () => {
  const code = page("stay-logged-in").sections.flatMap(({ blocks }) => blocks)
    .filter((block) => block.type === "code");
  const metadata = JSON.parse(
    code.find(({ language }) => language === "json")!.code,
  );
  assertEquals(metadata.token_endpoint_auth_method, "private_key_jwt");
  assertEquals(metadata.grant_types.includes("refresh_token"), true);
  assertStringIncludes(code.at(-1)!.code, "oauthClient.revoke(did)");
});

Deno.test("the docs use the product's name", () => {
  for (
    const old of [
      "Atmosphere Login",
      "Continue with Atmosphere",
      "Sign in with",
      '"/apps"',
    ]
  ) assertEquals(everything.includes(old), false, old);
});

Deno.test("the code in the docs is the code in the examples", async () => {
  assertEquals(
    await read("./docs-examples.ts"),
    await docsExamplesModule(),
    "Run `deno task docs:examples`",
  );
});

Deno.test("every link inside the docs goes to a page and section that exist", () => {
  const sections = new Map(
    pages.map((one) => [
      docsHref(one.slug),
      new Set(one.sections.map(({ id }) => id)),
    ]),
  );
  const links = [
    ...everything.matchAll(/\]\((\/docs[^)]*)\)/g),
    ...everything.matchAll(/"href":"(\/docs[^"]*)"/g),
  ].map(([, link]) => link);
  assert(links.length > 20);
  for (const link of [...links, ...Object.values(MOVED_DOCS)]) {
    const [path, id] = link.split("#");
    assert(sections.has(path), link);
    if (id) assert(sections.get(path)!.has(id), link);
  }
  for (const slug of Object.keys(MOVED_DOCS)) {
    assertEquals(sections.has(docsHref(slug)), false, slug);
  }
});

Deno.test("Markdown keeps everything, with addresses that work anywhere", () => {
  for (const one of pages) {
    const markdown = docsPageMarkdown(one, SITE);
    assert(markdown.startsWith(`# ${one.title}\n`), one.slug);
    for (const { title, blocks } of one.sections) {
      assertStringIncludes(markdown, `\n## ${title}\n`);
      for (const block of blocks) {
        if (block.type === "code") assertStringIncludes(markdown, block.code);
      }
    }
    const words = markdown.replaceAll(/^```[\s\S]*?^```$/gm, "");
    assertEquals(words.includes("```"), false, `${one.slug} has an open fence`);
    assertEquals(/\]\(\//.test(words), false, `${one.slug} has a bare path`);
    assertEquals(/undefined|\[object/.test(words), false, one.slug);
    // Code inside bold would show its backticks on the page.
    assertEquals(
      (words.match(/\*\*.+?\*\*/g) ?? []).filter((bold) => bold.includes("`")),
      [],
      one.slug,
    );
  }
  assertStringIncludes(
    docsPageMarkdown(page("atmosphere-login"), SITE),
    `[Troubleshooting](${SITE}/docs/troubleshooting.md)`,
  );
});

Deno.test("llms.txt lists every page, and the full one has them all", () => {
  const list = llmsText(SITE);
  const full = llmsFullText(SITE);
  assert(list.startsWith("# Atmosphere Account\n\n> "));
  for (const one of pages) {
    assertStringIncludes(list, `(${SITE}${docsHref(one.slug)}.md)`);
    assertStringIncludes(full, `# ${one.title}\n`);
  }
});

Deno.test("Markdown only goes to whoever asks for it by name", () => {
  const browser =
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,*/*;q=0.8";
  for (const accept of [null, "", "*/*", browser, "text/markdown;q=0"]) {
    assertEquals(prefersMarkdown(accept), false, String(accept));
  }
  assertEquals(prefersMarkdown("text/html, text/markdown;q=0.5"), false);
  for (
    const accept of [
      "text/markdown",
      "text/markdown, text/html, */*",
      "Text/Markdown;q=1.0, text/html;q=0.7",
    ]
  ) assertEquals(prefersMarkdown(accept), true, accept);
});

Deno.test("the prompt sends agents to a page that has the whole job in it", () => {
  assertStringIncludes(
    agentPrompt(SITE),
    `${SITE}/docs/atmosphere-login.md`,
  );
  const guide = docsPageMarkdown(page("atmosphere-login"), SITE);
  for (
    const needed of [
      "npm install @atproto/oauth-client-node",
      "atmosphere-login-server.js",
      "Never log anyone in from the picker’s answer",
      "curl -si http://127.0.0.1:3000/login",
      "OAUTH_PRIVATE_KEY",
      "/docs/register-app.md",
    ]
  ) assertStringIncludes(guide, needed);
});

Deno.test("on a test deployment, the code uses that deployment", () => {
  const login = "https://login.staging.example";
  const markdown = buildDocsPages({ site: "https://staging.example", login })
    .map((one) => docsPageMarkdown(one, "https://staging.example")).join("\n");
  // Except to say what to change before going online.
  assertEquals(markdown.split(LOGIN).length - 1, 1);
  assertStringIncludes(markdown, "**Use the real service.**");
  assertEquals(everything.includes("Use the real service"), false);
  assertStringIncludes(markdown, `atmosphereOrigin: "${login}",`);
  assertEquals(everything.includes('atmosphereOrigin: \\"'), false);
});
