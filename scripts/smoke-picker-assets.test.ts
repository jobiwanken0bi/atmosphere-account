import {
  assertPickerAssetHosting,
  assertPickerPolicy,
  pickerScripts,
} from "./smoke-picker-assets.ts";
import { assertRejects, assertThrows } from "jsr:@std/assert@1";
import { loginMessageResponse } from "../components/login/LoginPage.tsx";

function assertEquals(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

Deno.test("picker assets must match the explicitly selected public host", () => {
  const direct = new Response("javascript");
  const proxied = new Response("javascript", {
    headers: { "x-atmosphere-appview-asset-proxy": "1" },
  });
  assertPickerAssetHosting(direct, "railway");
  assertPickerAssetHosting(proxied, "deno-deploy");
  assertThrows(
    () => assertPickerAssetHosting(direct, "deno-deploy"),
    Error,
    "did not include appview asset proxy header",
  );
  assertThrows(
    () => assertPickerAssetHosting(proxied, "railway"),
    Error,
    "unexpectedly used the appview asset proxy",
  );
});

Deno.test("picker smoke accepts the page as we serve it", async () => {
  const response = await loginMessageResponse(
    { title: "Hello", message: "Hello" },
    200,
  );
  const html = await response.text();
  const policy = response.headers.get("content-security-policy")!;
  assertEquals(pickerScripts(html).length, 1);
  await assertPickerPolicy(html, policy);
  await assertRejects(
    () => assertPickerPolicy(html.replace("<style>", "<style> "), policy),
    Error,
    "picker policy missing style-src",
  );
  await assertRejects(
    () => assertPickerPolicy(html, `${policy}; img-src 'unsafe-inline'`),
    Error,
    "unexpectedly included unsafe-",
  );
});

Deno.test("picker smoke refuses anything that would slow a login down", () => {
  const script = '<script type="module" src="/assets/login.js?v=1"></script>';
  assertEquals(pickerScripts(script), ["/assets/login.js?v=1"]);
  for (
    const [extra, problem] of [
      ['<link rel="stylesheet" href="/styles.css">', "needs a stylesheet"],
      ['<script src="/assets/client.js"></script>', "must load only"],
      ["<script>1</script>", "must load only"],
    ]
  ) {
    assertThrows(() => pickerScripts(script + extra), Error, problem);
  }
  assertThrows(() => pickerScripts(""), Error, "must load only");
});

Deno.test("picker smoke enforces the canonical login label", async () => {
  const source = await Deno.readTextFile(
    new URL("./smoke-picker-assets.ts", import.meta.url),
  );
  assertEquals(
    source.includes('assertContains(pickerHtml, "Continue with"'),
    false,
  );
  assertEquals(
    source.includes(
      'assertContains(pickerHtml, "Login with Atmosphere", "picker HTML")',
    ),
    true,
  );
});

Deno.test("picker smoke rejects the retired reference-client logo override", async () => {
  const source = await Deno.readTextFile(
    new URL("./smoke-picker-assets.ts", import.meta.url),
  );
  assertEquals(
    source.includes(
      'assertNotContains(\n    pickerHtml,\n    "/app-icon.svg",\n    "picker canonical app-profile identity",',
    ),
    true,
  );
  assertEquals(
    source.includes(
      'assertContains(pickerHtml, "/app-icon.svg", "picker reference app logo")',
    ),
    false,
  );
  assertEquals(source.includes(">Atmosphere Account</b>"), true);
});
