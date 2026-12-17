import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import { getMessages } from "../i18n/messages/index.ts";
import SamePost from "./SamePost.tsx";
import Sharing from "./Sharing.tsx";

const photo = renderToString(<SamePost />);
const html = renderToString(<Sharing />);
const { samePost, sharing: t } = getMessages("en");

Deno.test("the same photo has a tab, a caption and a layout in each app", () => {
  for (const app of ["feed", "album", "journal"] as const) {
    assertStringIncludes(photo, `id="view-${app}"`);
    assertStringIncludes(photo, `class="post-${app}"`);
    assertStringIncludes(photo, samePost.captions[app]);
  }
  // That's the whole idea. Who can see it belongs to the next section.
  assertEquals(photo.includes("share-in"), false);
  assertEquals(html.includes("post-view"), false);
});

Deno.test("every audience has a label and a description", () => {
  for (const audience of ["public", "club", "self"] as const) {
    assertStringIncludes(html, `aria-describedby="${audience}-note"`);
    assertStringIncludes(html, `id="${audience}-note"`);
    assertStringIncludes(html, t[`${audience}Note`]);
  }
  // It starts with a Space, so there's a bubble to see.
  const [club] = html.match(/<input[^>]*id="share-club"[^>]*>/)!;
  assertStringIncludes(club, "checked");
  // What a Space is gets explained right here, including the apps.
  const intro = renderToString(t.intro());
  assertStringIncludes(intro, "<strong>Space</strong>");
  assertStringIncludes(intro, "which apps can open it");
});

Deno.test("each private Space has its own switch for every app", () => {
  for (const audience of ["club", "self"]) {
    for (const app of ["feed", "album", "journal"]) {
      const [input] = html.match(
        new RegExp(`<input[^>]*id="${audience}-${app}"[^>]*>`),
      )!;
      assertStringIncludes(input, 'type="checkbox"');
      assertStringIncludes(input, `aria-labelledby="key-${app}"`);
      assertStringIncludes(html, `id="key-${app}"`);
      assertStringIncludes(html, `class="bubble-app ${app}"`);
    }
  }
  // One row of apps stays put while the audience changes.
  assertEquals(html.match(/class="app-keys"/g)?.length, 1);
  assertEquals(html.match(/class="app-key"/g)?.length, 3);
  assertStringIncludes(
    html,
    `role="group" aria-label="${t.access.question}"`,
  );
  // One question covers both rows.
  assertEquals(html.match(/<legend>/g)?.length, 1);
  assertStringIncludes(html, `<legend>${t.question}</legend>`);
  // Someone is always left outside.
  assertStringIncludes(html, 'class="guest anon"');
  // Public posts have no door to open. The stuck switches are only a joke, so
  // keyboards and screen readers never land on them.
  assertEquals(html.includes('id="public-feed"'), false);
  const stuck = html.match(/<input[^>]*class="key-public"[^>]*>/g)!;
  assertEquals(stuck.length, 3);
  for (const input of stuck) {
    assertEquals(/tabindex="-1"/i.test(input), true);
    assertStringIncludes(input, 'aria-hidden="true"');
  }
});
