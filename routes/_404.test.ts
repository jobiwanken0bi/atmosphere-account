import { assertEquals } from "jsr:@std/assert@1";
import { wantsNotFoundPage } from "./_404.tsx";

Deno.test("only a person opening a page gets the not-found screen", () => {
  const ask = (path: string, accept = "text/html", method = "GET") =>
    wantsNotFoundPage(
      new Request(`https://site.example${path}`, {
        method,
        headers: { accept },
      }),
    );
  assertEquals(ask("/nothing-here"), true);
  assertEquals(ask("/hosts/a/b/c"), true);
  for (
    const [path, accept, method] of [
      ["/api/nothing"],
      ["/assets/nope"],
      ["/.well-known/nope"],
      ["/favicon.png"],
      ["/nothing-here", "application/json"],
      ["/nothing-here", "text/html", "POST"],
    ] as const
  ) assertEquals(ask(path, accept, method), false, path);
});
