import {
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { renderToString } from "preact-render-to-string";
import Nav from "./Nav.tsx";

Deno.test("the brand links back to the top only on the homepage", () => {
  const home = renderToString(<Nav home />);
  assertStringIncludes(home, 'href="#page-top"');
  // Drawn in the page, so the name never blinks on the way to another one.
  assertStringIncludes(home, 'class="nav-mark"');
  assertStringIncludes(home, 'class="nav-logo-text"');
  assertEquals(home.includes("<img"), false);
  assertStringIncludes(home, 'aria-label="Atmosphere"');
  assertEquals(home.match(/href="#page-top"/g)?.length, 1);

  const otherPage = renderToString(<Nav />);
  assertStringIncludes(otherPage, 'href="/"');
  assertEquals(otherPage.includes('href="#page-top"'), false);
});

Deno.test("the bar checks where you were before it's drawn", () => {
  const html = renderToString(<Nav home />);
  const [, script] = html.match(/<script>(.*?)<\/script>/s)!;
  // It's written into the page as is, so nothing in it may need escaping.
  assertEquals(script.includes("&"), false);
  new Function(script);
  assertEquals(html.indexOf("<script>") < html.indexOf("nav-skip-link"), true);
});

Deno.test("nobody sees anything about accounts until they log in", () => {
  const html = renderToString(
    <Nav active="hosts" account={{ user: null }} />,
  );
  assertStringIncludes(html, 'href="/hosts"');
  assertStringIncludes(html, 'href="#main-content"');
  assertStringIncludes(html, "Skip to main content");
  assertStringIncludes(html, 'href="https://atstore.fyi/"');
  assertStringIncludes(html, 'aria-current="page"');
  assertEquals(html.includes('href="/docs"'), false);
  assertEquals(html.includes("nav-me"), false);
  assertEquals(html.includes("/signin"), false);
  assertEquals(html.includes("Login"), false);
});

Deno.test("your handle leads to what you run", () => {
  const html = renderToString(
    <Nav
      account={{
        user: { did: "did:plc:alice", handle: "alice.example" },
        avatarUrl: "/api/me/avatar?v=did%3Aplc%3Aalice",
      }}
    />,
  );
  const [link] = html.match(/<a[^>]*class="nav-me"[\s\S]*?<\/a>/)!;
  assertStringIncludes(link, 'href="/account"');
  assertStringIncludes(
    link,
    'aria-label="Manage, logged in as @alice.example"',
  );
  assertStringIncludes(link, 'src="/api/me/avatar?v=did%3Aplc%3Aalice');
  // Still there for anyone whose screen has no room for the handle.
  assertStringIncludes(html, 'href="/hosts"');
  assertStringIncludes(html, 'href="https://atstore.fyi/"');
});
