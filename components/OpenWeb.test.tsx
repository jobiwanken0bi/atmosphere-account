import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import { getMessages } from "../i18n/messages/index.ts";
import JoinAtmosphere from "../islands/JoinAtmosphere.tsx";
import Footer from "./Footer.tsx";
import Features from "./Features.tsx";
import YourChoice from "./ModerationAndAlgorithms.tsx";
import Hero from "./Hero.tsx";
import OpenWeb from "./OpenWeb.tsx";

Deno.test("the memes are one illustration with no real checks, payments, or account actions", () => {
  const html = renderToString(<OpenWeb />);
  assertStringIncludes(html, 'role="img"');
  assertStringIncludes(html, getMessages("en").openWeb.art);
  assertEquals(/<(?:a|form|button|input)\b/.test(html), false);
  assertStringIncludes(html, "/assets/side-eye.avif");
  assertEquals(html.match(/loading="lazy"/g)?.length, 3);
  const { openWeb } = getMessages("en");
  for (
    const copy of [openWeb.robot, openWeb.offer, openWeb.reply, openWeb.senator]
  ) {
    assertStringIncludes(html, copy);
  }
  assertStringIncludes(html, "On Instagram, TikTok, and X");
});

Deno.test("web badges and photo credits appear only in the homepage footer", () => {
  const home = renderToString(<Footer />);
  const compact = renderToString(<Footer variant="compact" />);
  const { footer } = getMessages("en");
  for (
    const credit of [
      "Anthony Quintano",
      "Molly Riley",
    ]
  ) {
    assertStringIncludes(home, credit);
    assertEquals(compact.includes(credit), false);
  }
  for (
    const label of [
      footer.stamp,
      footer.blockedStamp,
      footer.openWebStamp,
      footer.artCredits,
    ]
  ) {
    assertStringIncludes(home, label);
    assertEquals(compact.includes(label), false);
  }
});

Deno.test("the text faces are decorative reactions below the hero", () => {
  assertEquals(renderToString(<Hero />).includes("text-face"), false);
  for (const Section of [Features, YourChoice]) {
    assertEquals(
      /class="text-face [^"]+" aria-hidden="true"/.test(
        renderToString(<Section />),
      ),
      true,
    );
  }
});

Deno.test("the first screen offers an account before it explains one", () => {
  const { hero } = getMessages("en");
  const links = [
    ...renderToString(<Hero />).matchAll(
      /<a [^>]*href="([^"]+)"[^>]*>([^<]+)/g,
    ),
  ].map(([, href, text]) => [href, text]);
  assertEquals(links, [
    ["/signin?mode=create", hero.create],
    ["#about", hero.learn],
  ]);
});

Deno.test("nothing carries its own pause button and the account total remains a link", () => {
  const hero = renderToString(<Hero />);
  assertStringIncludes(hero, 'class="music-note" aria-hidden="true"');
  assertStringIncludes(hero, 'class="maxwell"');
  assertStringIncludes(hero, 'class="moment pocket-phone"');
  assertStringIncludes(hero, 'class="moment world-mail"');
  const date = new Date().toISOString();
  const join = renderToString(
    <JoinAtmosphere
      initialSnapshot={{ count: 42_000_001, updatedAt: date, checkedAt: date }}
    />,
  );
  assertStringIncludes(
    join,
    'aria-label="Join 42,000,001 others and counting."',
  );
  assertStringIncludes(join, '<span class="sr-only">42,000,001</span>');
  // The board is drawn from halves of each digit, so it stays out of the
  // accessibility tree.
  assertStringIncludes(join, 'class="flap-board" aria-hidden="true"');
  assertEquals(join.match(/class="flap"/g)?.length, 8);
  assertStringIncludes(join, 'href="https://bsky.jazco.dev/stats"');
  const fallback = renderToString(<JoinAtmosphere initialSnapshot={null} />);
  // One switch in the footer holds everything still instead.
  for (const html of [hero, join, fallback]) {
    assertEquals(html.includes('type="checkbox"'), false);
  }
  assertStringIncludes(fallback, getMessages("en").join.fallback);
  for (const html of [join, fallback]) {
    assertStringIncludes(html, "/assets/party-dance.avif");
    assertStringIncludes(html, 'loading="lazy"');
  }
});

Deno.test("sticker strips match their animation steps with a final resting frame", async () => {
  for (
    const [name, width, height, steps = 24] of [
      ["exit-sign", 64, 48],
      ["winged-heart", 72, 74],
      ["heart-phone", 48, 60],
      ["buddy-computer", 40, 36],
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
    assertEquals(header.getUint32(16), width * (steps + 1), name);
    assertEquals(header.getUint32(20), height, name);
  }
});
