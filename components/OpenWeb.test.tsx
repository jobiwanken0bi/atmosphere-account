import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import { getMessages } from "../i18n/messages/index.ts";
import Footer from "./Footer.tsx";
import OpenWeb from "./OpenWeb.tsx";

Deno.test("the parody profiles are a single illustration with no account actions", () => {
  const html = renderToString(<OpenWeb />);
  assertStringIncludes(html, 'role="img"');
  assertStringIncludes(html, getMessages("en").openWeb.art);
  assertEquals(/<(?:a|form|button|input)\b/.test(html), false);
  assertEquals(html.match(/loading="lazy"/g)?.length, 2);
});

Deno.test("web badges appear only in the homepage footer", () => {
  const home = renderToString(<Footer />);
  const compact = renderToString(<Footer variant="compact" />);
  const { footer } = getMessages("en");
  for (
    const label of [footer.stamp, footer.blockedStamp, footer.openWebStamp]
  ) {
    assertStringIncludes(home, label);
    assertEquals(compact.includes(label), false);
  }
});

Deno.test("pixel strips have 24 steps and a final resting frame", async () => {
  for (
    const [name, width, height] of [
      ["winged-heart", 72, 46],
      ["heart-phone", 48, 60],
      ["buddy-computer", 40, 36],
      ["instant-camera", 44, 46],
      ["heart-mail", 44, 42],
      ["friends", 88, 31],
      ["blocked", 88, 31],
      ["open-web", 88, 31],
    ] as const
  ) {
    const png = await Deno.readFile(
      new URL(`../static/assets/${name}.png`, import.meta.url),
    );
    const header = new DataView(png.buffer, png.byteOffset);
    assertEquals(header.getUint32(16), width * 25, name);
    assertEquals(header.getUint32(20), height, name);
  }
});
