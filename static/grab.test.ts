import { assertStringIncludes } from "jsr:@std/assert@1";

const read = (path: string) =>
  Deno.readTextFileSync(new URL(path, import.meta.url));

Deno.test("stickers are a mouse-only extra that never blocks the page", () => {
  const source = read("./grab.js");
  assertStringIncludes(source, "(hover: hover) and (pointer: fine)");
  assertStringIncludes(source, 'event.pointerType !== "mouse"');
  assertStringIncludes(source, "prefers-reduced-motion: reduce");
  assertStringIncludes(source, "clickThrough(item, event)");
});
