import sharp from "sharp";
import { generateSocialImages } from "./generate-previews.tsx";
import { Buffer } from "node:buffer";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

await generateSocialImages();

// Legacy asset for previously shared Explore links.
const exploreOgSvg = await readFile(join(root, "static/og-explore.svg"));
const exploreOgPng = await sharp(exploreOgSvg).png().resize(1200, 630)
  .toBuffer();
await writeFile(join(root, "static/og-explore.png"), exploreOgPng);
console.log("Wrote static/og-explore.png", exploreOgPng.length, "bytes");

// The sky behind the logo on the login screens, at three times its size.
const loginSky = await sharp(join(root, "static/assets/clouds.avif"))
  .extract({ left: 170, top: 100, width: 828, height: 828 })
  .resize(132, 132).webp({ quality: 80 }).toBuffer();
await writeFile(join(root, "static/assets/login-sky.webp"), loginSky);
console.log("Wrote static/assets/login-sky.webp", loginSky.length, "bytes");

const unionSvg = await readFile(join(root, "static/union.svg"));
const bg = { r: 0, g: 0, b: 0, alpha: 0 };
const icon32 = await sharp(unionSvg).resize(32, 32, {
  fit: "contain",
  background: bg,
}).png().toBuffer();
const icon16 = await sharp(unionSvg).resize(16, 16, {
  fit: "contain",
  background: bg,
}).png().toBuffer();
const pngToIco = (await import("npm:png-to-ico@3.0.1")).default;
const ico = await pngToIco([icon16, icon32]);
await writeFile(join(root, "static/favicon.ico"), Buffer.from(ico));
console.log("Wrote static/favicon.ico");
