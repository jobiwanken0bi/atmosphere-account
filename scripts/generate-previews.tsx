/** Render public social images offline. Chromium only runs in this task. */
import { chromium } from "playwright";
import sharp from "sharp";
import { renderToString } from "preact-render-to-string";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NavMark, NavName } from "../components/NavBrand.tsx";
import ContentVisualIcon from "../components/icons/ContentVisualIcon.tsx";
import { WindowBar } from "../components/SkyFrame.tsx";
import {
  type PreviewId,
  previewTitles,
  staticPreview,
} from "../lib/social-previews.ts";

const root = new URL("../", import.meta.url);
const site = new URL("static/", root);
const art = {
  key: "../../scripts/preview-art/key.webp",
  computer: "../../scripts/preview-art/computer.webp",
  crystal: "cloud-crystal.avif",
  phone: "../../scripts/preview-art/phone.webp",
  server: "host-server.avif",
  cloud: "host-cloud.avif",
  case: "feature-case.avif",
  star: "feature-star.avif",
  shield: "shield-aero.avif",
  sliders: "mixer-aero.avif",
  disc: "trinkets/disc.avif",
  controller: "trinkets/gamepad.avif",
  ball: "trinkets/eight-ball.avif",
  cursor: "trinkets/pointer.webp",
} as const;

type Art = keyof typeof art;
type Design = ["sky" | "window", Art, Art];
const designs: Record<PreviewId, Design> = {
  home: ["sky", "phone", "crystal"],
  hosts: ["sky", "cloud", "server"],
  create: ["sky", "star", "case"],
  signin: ["sky", "phone", "key"],
  login: ["sky", "key", "crystal"],
  welcome: ["sky", "case", "star"],
  docs: ["window", "disc", "computer"],
  account: ["window", "key", "sliders"],
  developer: ["window", "controller", "computer"],
  "app-settings": ["window", "computer", "sliders"],
  "claim-host": ["sky", "key", "server"],
  "verify-host": ["window", "shield", "cloud"],
  "register-host": ["window", "star", "server"],
  "manage-host": ["window", "sliders", "server"],
  "host-scenarios": ["window", "cloud", "computer"],
  "login-demo": ["window", "key", "controller"],
  "login-callback": ["window", "computer", "key"],
  privacy: ["window", "key", "shield"],
  terms: ["window", "case", "shield"],
  admin: ["window", "shield", "computer"],
  "admin-icons": ["window", "star", "sliders"],
  "admin-login": ["window", "phone", "shield"],
  "admin-takedowns": ["window", "sliders", "shield"],
  "not-found": ["sky", "ball", "computer"],
};

function ObjectArt({ name, side }: { name: Art; side: string }) {
  return (
    <div class={`art ${name} ${side}`}>
      <img src={`assets/${art[name]}`} alt="" />
    </div>
  );
}

function Cover({ id }: { id: PreviewId | "host-frame" }) {
  const host = id === "host-frame";
  const [style, left, right] = host
    ? ["window", "cloud", "server"] as const
    : designs[id];
  const lines = host ? [] : previewTitles[id].split("\n");
  return (
    <html>
      <head>
        <meta charSet="UTF-8" />
        <base href={site.href} />
        <link rel="stylesheet" href="assets/kit.css" />
        <link rel="stylesheet" href="../scripts/preview-art/cards.css" />
      </head>
      <body>
        <main class={`${style} ${id}`}>
          <div class="pane">
            {style === "window" && (
              <>
                <WindowBar />
                <div class="bar-title">
                  <NavName />
                  {host && <div class="host-label">Account host</div>}
                </div>
              </>
            )}
            {!host && (
              <div class="copy">
                {style === "sky" && <NavName />}
                <h1>{lines.map((line, i) => <span key={i}>{line}</span>)}</h1>
                {style === "sky" && <WindowBar />}
              </div>
            )}
          </div>
          <ObjectArt name={left} side="left" />
          <ObjectArt name={right} side="right" />
          {style === "window" ? <NavMark /> : (
            <>
              <div class="glint first"></div>
              <div class="glint second"></div>
            </>
          )}
          <div class="glint third"></div>
          <div class="glint fourth"></div>
          {id === "home" && (
            <>
              <div class="post">
                <span class="snap" />
                <span class="likes">
                  <ContentVisualIcon name="like" /> 24
                </span>
              </div>
              <div class="butterfly">
                <img src="assets/morpho-wing.svg" />
                <img src="assets/morpho-wing.svg" />
              </div>
              <div class="typing">
                <i />
                <i />
                <i />
              </div>
              <ObjectArt name="cursor" side="point" />
            </>
          )}
        </main>
      </body>
    </html>
  );
}

export async function generateSocialImages() {
  const browser = await chromium.launch();
  const dir = await Deno.makeTempDir({ prefix: "atmosphere-cards-" });
  try {
    await Deno.mkdir(new URL("og/", site), { recursive: true });
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
    });
    const missing: string[] = [];
    page.on("requestfailed", (request) => missing.push(request.url()));
    const input = dir + "/preview.html";
    const keys: (PreviewId | "host-frame")[] = [
      ...Object.keys(previewTitles) as PreviewId[],
      "host-frame",
    ];
    for (const id of keys) {
      const output = id === "host-frame"
        ? "/og/host-frame.jpg"
        : staticPreview(id).path;
      await Deno.writeTextFile(
        input,
        "<!doctype html>" + renderToString(<Cover id={id} />),
      );
      await page.goto(pathToFileURL(input).href);
      await page.evaluate(async () => {
        await document.fonts.ready;
        if (
          !document.fonts.check("600 90px 'DM Sans'") ||
          document.fonts.size === 0
        ) throw new Error("Missing DM Sans");
        await Promise.all([...document.images].map((i) => i.decode()));
        const title = document.querySelector("h1");
        if (title) {
          const width = Math.max(
            ...Array.from(
              title.children,
              (el) => el.getBoundingClientRect().width,
            ),
          );
          const safe = 552;
          if (width > safe) {
            title.style.fontSize =
              (parseFloat(getComputedStyle(title).fontSize) * safe / width) +
              "px";
          }
        }
      });
      const bitmap = sharp(await page.screenshot()).resize(1200, 630);
      if (missing.length) {
        throw Error("Missing preview artwork " + missing.join(", "));
      }
      const encoded = output.endsWith(".png")
        ? bitmap.png({ compressionLevel: 9, adaptiveFiltering: true })
        : bitmap.jpeg({
          quality: 92,
          chromaSubsampling: "4:4:4",
          mozjpeg: true,
        });
      const { size } = await encoded.toFile(
        fileURLToPath(new URL("static" + output, root)),
      );
      console.log(output, size);
    }
  } finally {
    await browser.close();
    await Deno.remove(dir, { recursive: true });
  }
}

if (import.meta.main) await generateSocialImages();
