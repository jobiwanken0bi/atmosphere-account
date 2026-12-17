import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import { getMessages } from "../i18n/messages/index.ts";
import Faq from "./Faq.tsx";
import Footer from "./Footer.tsx";
import OnePlace from "./OnePlace.tsx";
import Sharing from "./Sharing.tsx";
import YourChoice from "./ModerationAndAlgorithms.tsx";

const html = renderToString(<Faq />);
const { faq, yourChoice } = getMessages("en");

Deno.test("every question has its own link and only the first starts open", () => {
  const ids = faq.items.map(({ id }) => id);
  assertEquals(new Set(ids).size, ids.length);
  for (const { id, question } of faq.items) {
    assertStringIncludes(html, `id="faq-${id}"`);
    assertStringIncludes(html, question);
  }
  assertEquals(html.match(/<details[^>]* open/g)?.length, 1);
});

Deno.test("links into the FAQ point at a real question", () => {
  const sharing = renderToString(<Sharing />);
  for (const [, id] of sharing.matchAll(/href="#(faq-[^"]+)"/g)) {
    assertStringIncludes(html, `id="${id}"`);
  }
  assertStringIncludes(html, 'href="#faq-encryption"');
});

Deno.test("the FAQ doesn't promise encryption, lossless moves or total deletion", () => {
  const answer = (id: string) =>
    renderToString(faq.items.find((item) => item.id === id)!.answer());
  assertStringIncludes(answer("encryption"), "No.");
  assertStringIncludes(answer("moving"), "may not move");
  assertStringIncludes(answer("shutdown"), "recovery key");
  assertStringIncludes(answer("deleting"), "may already have a copy");
  assertEquals(
    getMessages("en").providers.footnote.includes("no data lost"),
    false,
  );
});

Deno.test("borrowed pictures are described and credited", () => {
  assertStringIncludes(html, 'role="img"');
  assertStringIncludes(html, faq.heckler);
  assertStringIncludes(renderToString(<YourChoice />), yourChoice.cutscene);
  const footer = renderToString(<Footer />);
  for (const credit of ["Joseph Ducreux, 1793", "crested macaque"]) {
    assertStringIncludes(footer, credit);
  }
});

Deno.test("what an account can hold stays open-ended", () => {
  const { onePlace } = getMessages("en");
  const section = renderToString(<OnePlace />);
  assertEquals(
    section.match(/class="kind-lock"/g)?.length,
    onePlace.privateItems.length,
  );
  // The rolling ideas are decoration. Only the resting words are announced.
  assertStringIncludes(
    section,
    `<span class="sr-only">${onePlace.next}</span>`,
  );
  assertStringIncludes(section, 'class="idea-window" aria-hidden="true"');
  assertStringIncludes(
    renderToString(
      faq.items.find(({ id }) => id === "more-than-posts")!.answer(),
    ),
    "no fixed list",
  );
});
