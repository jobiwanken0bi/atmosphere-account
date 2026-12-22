import { assertEquals } from "jsr:@std/assert@1";

const root = new URL("../", import.meta.url);

/** Every file of ours that an island brings along, found by its imports. */
function filesFor(island: string): Map<string, string> {
  const from = new Map<string, string>([[island, "itself"]]);
  for (const file of from.keys()) {
    const source = Deno.readTextFileSync(new URL(file, root));
    const imports = source.matchAll(
      /^\s*(import|export)\s+(?!type\b)(?:[^;"']*?\sfrom\s+)?["']([^"']+)["']/gm,
    );
    for (const [, , path] of imports) {
      const next = path.startsWith(".")
        ? new URL(path, new URL(file, root)).href.slice(root.href.length)
        : path;
      if (path.startsWith(".")) {
        if (!from.has(next)) from.set(next, file);
      } else if (path === "fresh") {
        throw new Error(`${island} reaches Fresh's server through ${file}`);
      }
    }
  }
  return from;
}

/**
 * One import is all it takes to send every visitor the server's own code or
 * the text of the whole site. Both have happened without anything looking wrong.
 */
Deno.test("islands leave the server and the full text catalog behind", () => {
  for (const { name } of Deno.readDirSync(new URL("islands/", root))) {
    if (!name.endsWith(".tsx") || name.includes(".test.")) continue;
    const files = filesFor(`islands/${name}`);
    assertEquals(files.get("i18n/messages/en.tsx"), undefined, name);
  }
});
