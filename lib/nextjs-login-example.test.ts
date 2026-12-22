import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { b64uEncode } from "./jose.ts";

const LOGIN = "https://login.atmosphereaccount.com";
const CALLBACK = "https://app.example/login/callback";

/** Put the example together the way its README says, and use it for real. */
Deno.test("the Next.js example starts a login, checks it and hands it to the app's own OAuth", async (t) => {
  const project = await Deno.makeTempDir();
  const files = [
    "lib/atmosphere.ts",
    "app/login/route.ts",
    "app/login/callback/route.ts",
  ];
  for (const file of files) {
    const source = await Deno.readTextFile(
      `examples/nextjs-atmosphere-login/${file}`,
    );
    await Deno.mkdir(`${project}/${file.replace(/\/[^/]+$/, "")}`, {
      recursive: true,
    });
    // Next.js finds these without their endings. Deno wants them.
    await Deno.writeTextFile(
      `${project}/${file}`,
      source.replace(/(lib\/(?:atmosphere|oauth))"/g, '$1.ts"'),
    );
  }
  await Deno.copyFile(
    "static/atmosphere-login-server.js",
    `${project}/lib/atmosphere-login-server.js`,
  );
  await Deno.writeTextFile(
    `${project}/lib/oauth.ts`,
    "export const startOAuth = (did: string) => Promise.resolve(`https://host.example/authorize?for=${did}`);",
  );
  const start = await import(`file://${project}/app/login/route.ts`);
  const callback = await import(
    `file://${project}/app/login/callback/route.ts`
  );

  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const realFetch = globalThis.fetch;
  let keyRequests = 0;
  globalThis.fetch = ((input: URL | string) => {
    assertEquals(String(input), `${LOGIN}/oauth/jwks.json`);
    keyRequests++;
    return Promise.resolve(
      Response.json({ keys: [{ ...publicJwk, kid: "now" }] }),
    );
  }) as typeof fetch;

  const begin = () => {
    const response: Response = start.GET();
    const picker = new URL(response.headers.get("location")!);
    return {
      picker,
      state: picker.searchParams.get("state")!,
      cookie: response.headers.get("set-cookie")!,
    };
  };
  const comeBack = (
    params: Record<string, string>,
    cookie?: string,
  ): Promise<Response> =>
    // Behind a proxy, the address a server sees isn't the public one.
    callback.GET(
      new Request(
        `http://10.0.0.4:3000/login/callback?${new URLSearchParams(params)}`,
        {
          headers: cookie
            ? { cookie: `theme=dark; ${cookie.split(";")[0]}` }
            : {},
        },
      ),
    );
  const choose = async (
    state: string,
    change: Record<string, unknown> = {},
  ) => {
    const now = Math.floor(Date.now() / 1000);
    const token = await signSelection({
      iss: LOGIN,
      aud: "https://app.example/oauth/client-metadata.json",
      sub: "did:plc:alice",
      handle: "alice.example",
      return_uri: CALLBACK,
      state,
      app_name: "Example",
      iat: now,
      exp: now + 120,
      jti: crypto.randomUUID(),
      ...change,
    }, pair.privateKey);
    return {
      selection_token: token,
      client_id: "https://app.example/oauth/client-metadata.json",
      state,
      did: "did:plc:alice",
      handle: "alice.example",
      iss: LOGIN,
    };
  };

  try {
    await t.step(
      "a good login goes on to the app's own OAuth, once",
      async () => {
        const { picker, state, cookie } = begin();
        assertEquals(picker.origin + picker.pathname, `${LOGIN}/login/select`);
        assertEquals(picker.searchParams.get("return_uri"), CALLBACK);
        assertStringIncludes(
          cookie,
          `__Host-atmosphere_login_${state}=1; Path=/`,
        );
        assertStringIncludes(cookie, "HttpOnly; SameSite=Lax; Secure");

        const answer = await choose(state);
        const response = await comeBack(answer, cookie);
        assertEquals(
          response.headers.get("location"),
          "https://host.example/authorize?for=did:plc:alice",
        );
        assertStringIncludes(response.headers.get("set-cookie")!, "Max-Age=0");
        assertEquals(
          (await comeBack(answer, cookie)).headers.get("location"),
          "/?login=failed",
        );
      },
    );

    await t.step(
      "a login from another browser, app or address is refused",
      async () => {
        const { state, cookie } = begin();
        const good = await choose(state);
        const refused = [
          comeBack(good),
          comeBack(good, begin().cookie),
          comeBack(
            await choose(state, { aud: "https://other.example/client.json" }),
            cookie,
          ),
          comeBack(
            await choose(state, { return_uri: "https://app.example/other" }),
            cookie,
          ),
          comeBack(
            await choose(state, { iss: "https://evil.example" }),
            cookie,
          ),
          comeBack({
            ...good,
            selection_token: `${good.selection_token.slice(0, -8)}AAAAAAAA`,
          }, cookie),
        ];
        for (const response of await Promise.all(refused)) {
          assertEquals(response.headers.get("location"), "/?login=failed");
        }
      },
    );

    await t.step("changing your mind just goes home", async () => {
      const { state, cookie } = begin();
      const response = await comeBack(
        { error: "access_denied", state },
        cookie,
      );
      assertEquals(response.headers.get("location"), "/");
    });

    await t.step(
      "the keys are only fetched once",
      () => assertEquals(keyRequests, 1),
    );
  } finally {
    globalThis.fetch = realFetch;
    await Deno.remove(project, { recursive: true });
  }
});

async function signSelection(claims: Record<string, unknown>, key: CryptoKey) {
  const part = (value: unknown) => b64uEncode(JSON.stringify(value));
  const signed = `${
    part({ alg: "ES256", typ: "atmosphere-login+jwt", kid: "now" })
  }.${part(claims)}`;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signed),
  );
  return `${signed}.${b64uEncode(new Uint8Array(signature))}`;
}
