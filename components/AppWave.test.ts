import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import { getMessages } from "../i18n/messages/index.ts";
import { ATSTORE_URL } from "../lib/app-discovery.ts";
import AppWave, { atmosphereApps } from "./AppWave.tsx";

Deno.test("homepage app wave uses compact, complete icon assets", async () => {
  assertEquals(atmosphereApps.length, 24);

  for (const app of atmosphereApps) {
    const info = await Deno.stat(
      new URL(`../static/atmosphere-app-icons/${app.file}`, import.meta.url),
    );
    assert(info.isFile, `${app.name} icon is missing`);
    assert(
      info.size <= 12_000,
      `${app.name} icon should stay compact, got ${info.size} bytes`,
    );
  }
});

Deno.test("the app ribbon has a complete still version before the 3D renderer loads", async () => {
  const html = renderToString(h(AppWave, {}));
  const { lottie } = getMessages("en");
  assertStringIncludes(html, lottie.networkAlt);
  assertStringIncludes(html, lottie.exploreApps);
  assertStringIncludes(html, `href="${ATSTORE_URL}"`);
  assertEquals(
    html.match(/\/atmosphere-app-icons\//g)?.length,
    atmosphereApps.length,
  );
  assertStringIncludes(html, 'src="/assets/cloud-crystal.webp');
  assertStringIncludes(html, 'data-field="/assets/union-field.png');
  assert(!html.includes("<canvas"));
  const control = html.match(/<label\b[^>]*>[^]*?<\/label>/)?.[0] ?? "";
  assertStringIncludes(control, "hidden");
  assertStringIncludes(control, 'type="checkbox"');
  assertStringIncludes(control, lottie.pause);

  const base = new URL("../static/assets/", import.meta.url);
  const poster = await Deno.stat(new URL("cloud-crystal.webp", base));
  const field = await Deno.readFile(new URL("union-field.png", base));
  assert(poster.isFile && poster.size > 0);
  const header = new DataView(field.buffer, field.byteOffset);
  assertEquals(
    header.getUint32(16),
    header.getUint32(20),
    "the distance field must be square",
  );
});
