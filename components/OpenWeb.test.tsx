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
  assertStringIncludes(html, "/assets/side-eye.webp");
  assertEquals(html.match(/loading="lazy"/g)?.length, 3);
  const { openWeb } = getMessages("en");
  for (const copy of [openWeb.robot, openWeb.offer, openWeb.reply]) {
    assertStringIncludes(html, copy);
  }
  assertStringIncludes(html, "Apps like Instagram, TikTok, and X");
});

Deno.test("web badges and photo credits appear only in the homepage footer", () => {
  const home = renderToString(<Footer />);
  const compact = renderToString(<Footer variant="compact" />);
  const { footer } = getMessages("en");
  for (
    const credit of [
      "AI-enhanced from a screenshot",
      "MEGA",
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
  for (const Section of [OpenWeb, Features, YourChoice]) {
    assertEquals(
      /class="text-face [^"]+" aria-hidden="true"/.test(
        renderToString(<Section />),
      ),
      true,
    );
  }
});

Deno.test("the hero loops have pause controls and the account total remains a link", () => {
  const hero = renderToString(<Hero />);
  assertStringIncludes(hero, 'class="music-note" aria-hidden="true"');
  assertStringIncludes(hero, 'class="maxwell"');
  const { pauseMaxwell, pausePhone, pauseGlobe } = getMessages("en").social;
  for (const label of [pauseMaxwell, pausePhone, pauseGlobe]) {
    assertStringIncludes(hero, label);
  }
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
  assertStringIncludes(join, "42,000,001</a>");
  assertStringIncludes(join, 'href="https://bsky.jazco.dev/stats"');
  const fallback = renderToString(<JoinAtmosphere initialSnapshot={null} />);
  assertStringIncludes(fallback, getMessages("en").join.fallback);
  for (const html of [join, fallback]) {
    assertStringIncludes(html, "/assets/party-dance.webp");
    assertStringIncludes(html, 'loading="lazy"');
    assertStringIncludes(html, getMessages("en").join.pauseDance);
  }
});

Deno.test("sticker strips match their animation steps with a final resting frame", async () => {
  for (
    const [name, width, height, steps = 24] of [
      ["ad-bin", 48, 60],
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
    assertEquals(header.getUint32(16), width * (steps + 1), name);
    assertEquals(header.getUint32(20), height, name);
  }
});
