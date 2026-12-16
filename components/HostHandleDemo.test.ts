import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import { getMessages } from "../i18n/messages/index.ts";
import HostHandleDemo from "./HostHandleDemo.tsx";

Deno.test("the handle preview offers five examples including Eurosky and a personal domain", () => {
  const demo = getMessages("en").providers.handleExplainer;
  const html = renderToString(h(HostHandleDemo, {}));
  assertStringIncludes(html, demo.preview);
  assertEquals(html.match(/<label\b/g)?.length, 1);
  assertEquals(html.match(/<select\b/g)?.length, 1);
  assertEquals(html.match(/<option\b/g)?.length, 5);
  for (const { label, prefix, suffix } of demo.examples) {
    assertStringIncludes(html, label);
    assertStringIncludes(html, `@${prefix}${suffix}`);
  }
  assertStringIncludes(html, "@you.bsky.social");
  assertStringIncludes(html, "@you.eurosky.social");
  assertStringIncludes(demo.body, "@you.eurosky.social");
  assertEquals((html + demo.body).includes("sprk.so"), false);
  assertStringIncludes(html, "@you.com");
  assertEquals(/<(form|a|button|input)\b/.test(html), false);
});
