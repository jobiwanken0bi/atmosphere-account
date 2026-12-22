import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import {
  browserOnlyButtonSnippet,
  loginButtonSnippet,
  loginServerSnippet,
  pinnedLoginScriptSnippet,
} from "./atmosphere-login-snippets.ts";

const app = {
  clientId: "https://app.example/client.json",
  returnUri: "https://app.example/auth/done?from=atmosphere",
};

Deno.test("the button works as a plain link before its script loads", () => {
  assertEquals(
    loginButtonSnippet({ atmosphereOrigin: "https://login.example/path?x=1" }),
    `<a href="/login" data-atmosphere-login>Login with Atmosphere</a>
<script src="https://login.example/atmosphere-login.js" defer></script>`,
  );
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

Deno.test("a pinned script names its version and integrity", () => {
  const snippet = pinnedLoginScriptSnippet();
  assertEquals(
    /\/sdk\/\d+\.\d+\.\d+\/atmosphere-login\.js"/.test(snippet),
    true,
  );
  assertEquals(/integrity="sha384-[\w+/=]{64}"/.test(snippet), true);
  assertStringIncludes(snippet, 'crossorigin="anonymous"');
});
