import {
  assertPickerAssetHosting,
  assertPickerStyles,
  extractHtmlAssetPaths,
  extractJsImports,
  isGeneratedPickerAssetPath,
} from "./smoke-picker-assets.ts";
import { assertThrows } from "jsr:@std/assert@1";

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

Deno.test("picker smoke recognizes direct and appview-namespaced assets", () => {
  const html = [
    '<link rel="stylesheet" href="/styles.css">',
    '<script src="/signin-preview.js"></script>',
    '<script type="module">import { boot } from "/_appview/assets/client.js";</script>',
    '<script src="/assets/legacy-client.js"></script>',
  ].join("");
  const assets = extractHtmlAssetPaths(html);

  assertEquals(assets.stylesheets, ["/styles.css"]);
  assertEquals(assets.staticScripts, ["/signin-preview.js"]);
  assertEquals(assets.generatedAssets, [
    "/_appview/assets/client.js",
    "/assets/legacy-client.js",
  ]);
  assertEquals(isGeneratedPickerAssetPath("/static/app.js"), false);
});

Deno.test("picker smoke follows imports within the appview asset namespace", () => {
  const imports = extractJsImports(
    [
      'import value from "./shared.js";',
      'import("/assets/legacy.js");',
      'import("/static/ignored.js");',
    ].join(""),
    new URL("https://example.com/_appview/assets/client.js"),
  );

  assertEquals(imports, [
    "/_appview/assets/shared.js",
    "/assets/legacy.js",
  ]);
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
  assertEquals(source.includes(">Atmosphere Account</h2>"), true);
  assertEquals(source.includes("login-picker-app-mark"), true);
});

Deno.test("picker requires the shared styles and host handoff styles", async () => {
  const common = await Deno.readTextFile(
    new URL("../static/styles.css", import.meta.url),
  );
  const pages = await Deno.readTextFile(
    new URL("../static/assets/screens.css", import.meta.url),
  );
  assertPickerStyles([common, pages], "picker");
  assertThrows(
    () => assertPickerStyles([common], "picker"),
    Error,
    ".login-picker-card",
  );
  assertThrows(
    () => assertPickerStyles([pages], "picker"),
    Error,
    "--font-ui:",
  );
});
