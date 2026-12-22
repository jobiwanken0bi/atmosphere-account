import { assertEquals } from "jsr:@std/assert@1";
import {
  extractHtmlAssetPaths,
  extractJsImports,
  isGeneratedAssetPath,
} from "./page-assets.ts";

Deno.test("page assets include direct and appview-namespaced assets", () => {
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
  assertEquals(isGeneratedAssetPath("/static/app.js"), false);
});

Deno.test("page assets follow imports within the appview asset namespace", () => {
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
