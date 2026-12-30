import {
  assertEquals,
  assertMatch,
  assertStringIncludes,
} from "jsr:@std/assert@1";
import {
  browserOnlyButtonSnippet,
  loginButtonSnippet,
  loginServerSnippet,
} from "./atmosphere-login-snippets.ts";

const app = {
  clientId: "https://app.example/client.json",
  returnUri: "https://app.example/auth/done?from=atmosphere",
};

Deno.test("the button works as a plain link before its script loads", () => {
  assertStringIncludes(
    loginButtonSnippet(),
    '<a href="/login" data-atmosphere-login>Login with Atmosphere</a>\n<script',
  );
});

Deno.test("the script is one exact version that never holds up the page", () => {
  for (
    const snippet of [loginButtonSnippet(), browserOnlyButtonSnippet(app)]
  ) {
    assertMatch(
      snippet,
      /<script\s+src="https:\/\/login\.atmosphereaccount\.com\/sdk\/\d+\.\d+\.\d+\/atmosphere-login\.js"\s+integrity="sha384-[\w+/=]{64}"\s+crossorigin="anonymous"\s+async\n><\/script>/,
    );
  }
});

Deno.test("a page's button for new accounts says it can start the signup", () => {
  assertStringIncludes(
    browserOnlyButtonSnippet({ ...app, create: true }),
    '<button\n  data-atmosphere-login="create"\n  data-signup\n  data-client-id=',
  );
  assertStringIncludes(
    browserOnlyButtonSnippet(app),
    "<button\n  data-atmosphere-login\n  data-client-id=",
  );
});

Deno.test("the script only names another picker when it isn't the usual one", () => {
  assertStringIncludes(
    loginButtonSnippet({ atmosphereOrigin: "https://login.example/path?x=1" }),
    'data-atmosphere-origin="https://login.example"\n></script>',
  );
  assertEquals(loginButtonSnippet().includes("data-atmosphere-origin"), false);
});

Deno.test("values are escaped for where they're pasted", () => {
  assertStringIncludes(
    browserOnlyButtonSnippet({
      ...app,
      clientId: 'https://a.example/?a=1&b="<',
    }),
    'data-client-id="https://a.example/?a=1&amp;b=&quot;&lt;"',
  );
  assertStringIncludes(
    loginServerSnippet({ ...app, clientId: 'https://a.example/"' }),
    'clientId: "https://a.example/\\"",',
  );
});

Deno.test("server code only names another picker when it isn't the usual one", () => {
  const usual = loginServerSnippet(app);
  assertStringIncludes(usual, "// GET /auth/done\n");
  assertEquals(usual.includes("atmosphereOrigin"), false);
  assertStringIncludes(
    loginServerSnippet({ ...app, atmosphereOrigin: "http://127.0.0.1:5173/" }),
    'atmosphereOrigin: "http://127.0.0.1:5173",',
  );
});

Deno.test("server code clears the login's cookie whatever the answer is", () => {
  const code = loginServerSnippet(app);
  assertStringIncludes(code, "backToLogin(result.cookie)");
  assertStringIncludes(code, "startOAuth(result.account.did, result.cookie)");
});
