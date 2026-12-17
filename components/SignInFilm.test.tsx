import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import { getMessages } from "../i18n/messages/index.ts";
import BlueskySection from "./BlueskySection.tsx";

Deno.test("the host explainer is a local movie link with no initial playback request", () => {
  const html = renderToString(<BlueskySection />);
  assertStringIncludes(html, 'href="/assets/sign-in.mp4');
  assertStringIncludes(html, "/assets/sign-in-cover.webp");
  assertStringIncludes(html, 'preload="none"');
  assertEquals(/<(?:video|source)\b[^>]*\bsrc=/.test(html), false);
  assertStringIncludes(html, 'class="trinket t-cross-stitch"');
  assertEquals(html.includes('class="box-cat"'), false);
});

Deno.test("the sign-in demo describes the host journey without invoking a real login", () => {
  const html = renderToString(<BlueskySection />);
  const film = getMessages("en").providers.film;
  assertStringIncludes(html, film.watch(30));
  assertStringIncludes(html, 'max="30"');
  assertEquals(html.match(/>0:30<\/span>/g)?.length, 2);
  for (const step of film.steps) assertStringIncludes(html, step);
  assertStringIncludes(html, 'aria-describedby="film-words"');
  assertEquals(
    /<form\b|type="password"|href="\/(?:login|oauth|signin)/.test(html),
    false,
  );
  assertEquals(film.steps.join(" ").includes("Login with Atmosphere"), false);
});
