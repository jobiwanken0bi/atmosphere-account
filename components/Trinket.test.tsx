import {
  assertEquals,
  assertMatch,
  assertStringIncludes,
} from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import { getMessages } from "../i18n/messages/index.ts";
import Features from "./Features.tsx";
import Footer from "./Footer.tsx";

const read = (path: string) =>
  Deno.readTextFileSync(new URL(path, import.meta.url));

Deno.test("every old-web trinket has a style, a file and a recorded source", () => {
  const names = [...read("./Trinket.tsx").matchAll(/\| "([a-z-]+)"/g)]
    .map(([, name]) => name);
  const files = [
    ...Deno.readDirSync(
      new URL("../static/assets/trinkets/", import.meta.url),
    ),
  ].map(({ name }) => name.replace(/\.(avif|webp)$/, ""));
  assertEquals(names.toSorted(), files.toSorted());
  const css = read("../static/assets/home.css");
  const sources = read("../docs/homepage-art.md");
  for (const name of names) {
    const file = `${name}\\.(avif|webp)`;
    assertMatch(css, new RegExp(`url\\("/assets/trinkets/${file}"\\)`));
    assertMatch(sources, new RegExp(file));
  }
});

Deno.test("trinkets are decoration, with one switch to pause them", () => {
  const html = renderToString(<Features />);
  for (const [tag] of html.matchAll(/<span class="trinket[^>]*>/g)) {
    assertStringIncludes(tag, 'aria-hidden="true"');
  }
  const { pauseGifs } = getMessages("en").footer;
  assertStringIncludes(renderToString(<Footer />), pauseGifs);
  assertEquals(
    renderToString(<Footer variant="compact" />).includes(pauseGifs),
    false,
  );
});
