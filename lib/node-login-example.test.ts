import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { exampleCode } from "./docs-login-pages.ts";
import { b64uEncode } from "./jose.ts";

/** Stands in for the OAuth library: whoever `did` names is who comes back.
 * `signup` is the host that was asked for a new account. */
const FAKE_OAUTH = `
export const requestLocalLock = undefined;
export const JoseKey = {};
export const atprotoLoopbackClientMetadata = (client_id) => ({ client_id });
export class NodeOAuthClient {
  constructor({ clientMetadata }) { this.clientMetadata = clientMetadata; this.jwks = { keys: [] }; }
  identityResolver = {
    async resolve(name) {
      if (name === "did:plc:new") return { did: name, handle: "new.example" };
      if (name === "did:plc:broken") return { did: name, handle: "handle.invalid" };
      if (name !== "alice.example") throw new Error("no such handle");
      return { did: "did:plc:alice", handle: name };
    },
  };
  authorize(who, { state, prompt }) {
    const asked = prompt === "create" ? { signup: who } : { did: who };
    return new URL("https://host.example/authorize?" + new URLSearchParams({ ...asked, state }));
  }
  callback(params) {
    if (!params.has("did")) throw new Error("unknown login");
    const did = params.get("did");
    return { session: { did, signOut: () => console.log("signed out " + did) }, state: params.get("state") };
  }
  async revoke(did) { console.log("revoked " + did); }
}`;

/** Runs the server people copy from the docs, and logs in to it. */
Deno.test("the example server logs people in, and only the right ones", async () => {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const picker = Deno.serve(
    { port: 0, hostname: "127.0.0.1", onListen() {} },
    () => Response.json({ keys: [{ ...jwk, kid: "now" }] }),
  );
  const login = `http://127.0.0.1:${picker.addr.port}`;
  const free = Deno.listen({ port: 0, hostname: "127.0.0.1" });
  const { port } = free.addr as Deno.NetAddr;
  free.close();
  const app = `http://127.0.0.1:${port}`;

  const folder = await Deno.makeTempDir();
  await Deno.writeTextFile(`${folder}/oauth.js`, FAKE_OAUTH);
  await Deno.copyFile(
    "static/atmosphere-login-server.js",
    `${folder}/atmosphere-login-server.js`,
  );
  await Deno.writeTextFile(
    `${folder}/server.js`,
    exampleCode("node-atmosphere-login/server.js", login)
      .replace('"@atproto/oauth-client-node"', '"./oauth.js"'),
  );
  const server = new Deno.Command(Deno.execPath(), {
    args: ["run", "-A", "--no-config", "--no-lock", `${folder}/server.js`],
    env: { PORT: String(port) },
    stdout: "piped",
    stderr: "null",
  }).spawn();
  const output = server.stdout.pipeThrough(new TextDecoderStream()).getReader();
  let printed = "";
  const waitFor = async (text: string) => {
    while (!printed.includes(text)) {
      const { value, done } = await output.read();
      assert(!done, `the server stopped before saying “${text}”`);
      printed += value;
    }
  };

  /** One browser: it keeps its cookies and doesn't follow redirects. */
  const browser = () => {
    const jar = new Map<string, string>();
    return {
      jar,
      async go(
        path: string,
        method = "GET",
        from: Record<string, string> = { "sec-fetch-site": "same-origin" },
      ) {
        const response = await fetch(new URL(path, app), {
          method,
          redirect: "manual",
          headers: {
            cookie: [...jar].map((pair) => pair.join("=")).join("; "),
            ...from,
          },
        });
        for (const set of response.headers.getSetCookie()) {
          const [, name, value] = set.match(/^([^=]+)=([^;]*)/)!;
          if (set.includes("Max-Age=0")) jar.delete(name);
          else jar.set(name, value);
        }
        return {
          text: await response.text(),
          to: response.headers.get("location") ?? "",
        };
      },
    };
  };
  /** An account, or the address of a host to make one at. */
  const choose = async (location: string, chosen: string) => {
    const query = new URL(location).searchParams;
    const [aud, return_uri, state] = ["client_id", "return_uri", "state"]
      .map((name) => query.get(name)!);
    const now = Math.floor(Date.now() / 1000);
    const part = (value: unknown) => b64uEncode(JSON.stringify(value));
    const [typ, answer] = chosen.startsWith("did:")
      ? ["atmosphere-login+jwt", { sub: chosen, handle: "alice.example" }]
      : ["atmosphere-signup+jwt", { signup_host: chosen }];
    const signed = `${part({ alg: "ES256", typ, kid: "now" })}.${
      part({
        iss: login,
        aud,
        ...answer,
        return_uri,
        state,
        app_name: "Example",
        iat: now,
        exp: now + 120,
        jti: crypto.randomUUID(),
      })
    }`;
    const signature = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      pair.privateKey,
      new TextEncoder().encode(signed),
    );
    return `${return_uri}?${new URLSearchParams({
      selection_token: `${signed}.${b64uEncode(new Uint8Array(signature))}`,
      client_id: aud,
      state,
    })}`;
  };
  /** As far as their host, which says it's `did`. */
  const reachHost = async (
    { go }: ReturnType<typeof browser>,
    did = "did:plc:alice",
  ) => {
    const { to } = await go("/login");
    assert(to.startsWith(`${login}/login/select?`), to);
    const host = new URL((await go(await choose(to, "did:plc:alice"))).to);
    assertEquals(host.origin, "https://host.example");
    host.searchParams.set("did", did);
    return `/oauth/callback${host.search}`;
  };
  /** As far as the host they chose, where they make `did`. */
  const reachSignup = async (
    { go }: ReturnType<typeof browser>,
    did = "did:plc:new",
  ) => {
    const { to } = await go("/signup");
    const asked = new URL(to).searchParams;
    assertEquals([asked.get("prompt"), asked.get("signup")], [
      "create",
      "host",
    ]);
    const host = new URL(
      (await go(await choose(to, "https://new.example"))).to,
    );
    assertEquals(host.searchParams.get("signup"), "https://new.example");
    assertEquals(host.searchParams.has("did"), false);
    host.searchParams.set("did", did);
    return `/oauth/callback${host.search}`;
  };

  try {
    await waitFor("Open ");
    const alice = browser();
    assertStringIncludes((await alice.go("/")).text, "data-atmosphere-login");
    const back = await reachHost(alice);
    assertEquals(alice.jar.has("session"), false, "logged in by the picker");
    await alice.go(back);
    assertStringIncludes((await alice.go("/")).text, "alice.example");

    // Someone else's login link doesn't log you in as them.
    const victim = browser();
    await victim.go(await reachHost(browser()));
    assertEquals(victim.jar.has("session"), false);
    // Nor does coming back from the host as somebody else.
    const switched = browser();
    await switched.go(await reachHost(switched, "did:plc:mallory"));
    assertEquals(switched.jar.has("session"), false);
    await waitFor("signed out did:plc:mallory");

    // A new account gets its name from the host.
    const newcomer = browser();
    assertStringIncludes(
      (await newcomer.go("/")).text,
      'data-atmosphere-login="create"',
    );
    const made = await reachSignup(newcomer);
    assertEquals(newcomer.jar.has("session"), false, "logged in by the picker");
    await newcomer.go(made);
    assertStringIncludes((await newcomer.go("/")).text, "as new.example");
    await newcomer.go(await reachSignup(newcomer, "did:plc:broken"));
    assertStringIncludes((await newcomer.go("/")).text, "as did:plc:broken");
    // Somebody else's signup isn't yours either.
    const lured = browser();
    await lured.go(await reachSignup(browser()));
    assertEquals(lured.jar.has("session"), false);
    await waitFor("signed out did:plc:new");

    for (
      const path of ["/login/callback?state=made-up", "/oauth/callback?code=x"]
    ) {
      const stranger = browser();
      assertEquals((await stranger.go(path)).to, "/");
      assertEquals(stranger.jar.size, 0);
    }

    // The picker is no longer needed.
    const typed = browser();
    const form = "/login/handle?handle=";
    const { to } = await typed.go(`${form}%20%40alice.example`);
    await typed.go(`/oauth/callback${new URL(to).search}`);
    assertStringIncludes((await typed.go("/")).text, "alice.example");
    await typed.go("/logout", "POST");
    assertEquals((await typed.go(`${form}nobody.example`)).to, "/");
    const typedFrom = async (from: Record<string, string>) =>
      (await typed.go(`${form}alice.example`, "GET", from)).to;
    assertEquals(await typedFrom({ "sec-fetch-site": "cross-site" }), "/");
    // Older browsers only say which page.
    assertStringIncludes(await typedFrom({ referer: `${app}/` }), "authorize");
    assertEquals(await typedFrom({ referer: "https://evil.example/" }), "/");
    assertEquals(await typedFrom({}), "/");

    // Back from their host to the picker, and on with another account.
    const unsure = browser();
    const { to: opened } = await unsure.go("/login");
    for (const did of ["did:plc:alice", "did:plc:other"]) {
      const { to } = await unsure.go(await choose(opened, did));
      assertEquals(new URL(to).searchParams.get("did"), did);
    }

    // An address nobody can read doesn't stop the server.
    const odd = await Deno.connect({ hostname: "127.0.0.1", port });
    await odd.write(
      new TextEncoder().encode("GET // HTTP/1.1\r\nHost: x\r\n\r\n"),
    );
    await odd.read(new Uint8Array(64));
    odd.close();

    const phone = browser();
    await phone.go(await reachHost(phone));
    await phone.go("/logout", "POST");
    assertStringIncludes((await phone.go("/")).text, "data-atmosphere-login");
    assertStringIncludes((await alice.go("/")).text, "alice.example");
    assertEquals(printed.includes("revoked"), false, "still logged in here");
    await alice.go("/logout", "POST");
    await waitFor("revoked did:plc:alice");
  } finally {
    server.kill();
    await output.cancel();
    await server.status;
    await picker.shutdown();
    await Deno.remove(folder, { recursive: true });
  }
});
