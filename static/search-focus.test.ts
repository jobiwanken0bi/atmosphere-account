import {
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.test("search focus follows the outer pill", async () => {
  const styles = await Deno.readTextFile(
    new URL("./assets/kit.css", import.meta.url),
  );
  const outer = styles.match(/\.search:focus-within\s*\{([^}]+)\}/)?.[1] ?? "";
  const input = styles.match(/\.search input:focus\s*\{([^}]+)\}/)?.[1] ?? "";

  assertStringIncludes(outer, "0 0 0 3px");
  assertStringIncludes(input, "outline: none");
});
