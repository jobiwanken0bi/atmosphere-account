import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.test("the loading spinner reads a stable form action attribute", async () => {
  const source = await Deno.readTextFile(
    new URL("./page-skeleton.js", import.meta.url),
  );
  assertEquals(source.includes('form.getAttribute("action")'), true);
  assertEquals(source.includes("new URL(form.action"), false);
});
