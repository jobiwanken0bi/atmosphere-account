import { renderSvgPng } from "./image-processing.ts";
import opentype from "opentype.js";

export const HOST_SOCIAL_CARD_WIDTH = 1200;
export const HOST_SOCIAL_CARD_HEIGHT = 630;
export const HOST_SOCIAL_CARD_VERSION = "3";
export const HOST_SOCIAL_DESCRIPTION = "Atmosphere Account Host";

export interface HostSocialCardInput {
  name: string;
  handle?: string | null;
  domain: string;
  avatarDataUrl?: string | null;
  handleIconDataUrl?: string | null;
}

export interface HostSocialPageMetaInput {
  host: string;
  name: string;
  publicOrigin: string;
}

interface HostSocialFontPath {
  toPathData(decimalPlaces?: number): string;
}

export interface HostSocialFont {
  getPath(
    text: string,
    x: number,
    y: number,
    fontSize: number,
    options?: { kerning?: boolean },
  ): HostSocialFontPath;
  getAdvanceWidth(
    text: string,
    fontSize: number,
    options?: { kerning?: boolean },
  ): number;
}

/** Keep link text and generated artwork on one canonical host identity. */
export function buildHostSocialPageMeta(input: HostSocialPageMetaInput) {
  const encodedHost = encodeURIComponent(input.host);
  return {
    title: input.name,
    description: HOST_SOCIAL_DESCRIPTION,
    ogType: "website" as const,
    canonicalUrl: new URL(`/hosts/${encodedHost}/`, input.publicOrigin).href,
    imageUrl: new URL(
      `/api/og/host/${encodedHost}?v=${HOST_SOCIAL_CARD_VERSION}`,
      input.publicOrigin,
    ).href,
    imageAlt: `${input.name} — ${HOST_SOCIAL_DESCRIPTION}`,
    imageType: "image/png",
    imageWidth: HOST_SOCIAL_CARD_WIDTH,
    imageHeight: HOST_SOCIAL_CARD_HEIGHT,
  };
}

let atmosphereHandleIconPromise: Promise<string | null> | null = null;
let hostSocialFontPromise: Promise<HostSocialFont> | null = null;

/** Convert every runtime label to paths so rendering never depends on host fonts. */
export function loadHostSocialFont(): Promise<HostSocialFont> {
  hostSocialFontPromise ??= Deno.readFile(
    "static/fonts/NotoSans-Regular.ttf",
  ).then((bytes) => {
    const parser = opentype as unknown as {
      parse(buffer: ArrayBuffer): HostSocialFont;
    };
    return parser.parse(bytes.buffer as ArrayBuffer);
  });
  return hostSocialFontPromise;
}

/** Reuse the site glyph rather than substituting a typographic `@`. */
export function loadAtmosphereHandleIconDataUrl(): Promise<string | null> {
  atmosphereHandleIconPromise ??= Deno.readTextFile("static/union.svg")
    .then((svg) => {
      const recolored = svg.replace('fill="white"', 'fill="#164fa6"');
      return `data:image/svg+xml;base64,${
        new TextEncoder().encode(recolored).toBase64()
      }`;
    })
    .catch(() => null);
  return atmosphereHandleIconPromise;
}

// Only the public profile layer varies per host. Render the detailed artwork
// once in gen:previews, and reuse it without needing a browser on the server.
let framePromise: Promise<string> | undefined;

export async function renderHostSocialCardPng(
  input: HostSocialCardInput,
): Promise<Uint8Array> {
  framePromise ??= Deno.readFile("static/og/host-frame.jpg")
    .then((bytes) => `data:image/jpeg;base64,${bytes.toBase64()}`);
  const [font, frame] = await Promise.all([loadHostSocialFont(), framePromise]);
  return await renderSvgPng(buildHostSocialCardSvg(input, font, frame));
}

export function buildHostSocialCardSvg(
  input: HostSocialCardInput,
  font?: HostSocialFont,
  frame?: string,
): string {
  const name = normalizedName(input.name);
  const lines = titleLines(name);
  const handle = normalizedIdentity(input.handle, 48)?.replace(/^@+/, "");
  const domain = normalizedIdentity(input.domain, 64) ?? "Account host";
  const showDomain = domain !== handle && domain !== name;
  // Balance the profile when a handle or a repeated domain is omitted.
  const shift = (2 - Number(!!handle) - Number(showDomain)) * 15;
  const stacked = lines.length > 1;
  const size = stacked ? 132 : 156;
  const x = 600 - size / 2;
  const y = (stacked ? 157 : 164) + shift;
  const initial = Array.from(name)[0].toUpperCase();
  const icon = handle && input.handleIconDataUrl;
  const identityY = (stacked ? 483 : 467) + shift;
  const identity = [
    handle &&
    centeredText(handle, identityY, 29, "#164fa6", .75, icon || undefined),
    showDomain &&
    centeredText(
      domain,
      identityY + (handle ? 38 : 0),
      handle ? 25 : 30,
      "#374e72",
      .55,
    ),
  ].filter(Boolean).join("\n");

  // Keep names, handles and domains readable in a centered square crop too.
  function fit(text: string, maxSize: number, maxWidth = 550) {
    const width = textWidth(font, text, maxSize);
    return width <= maxWidth ? maxSize : maxSize * maxWidth / width;
  }
  function centeredText(
    text: string,
    baseline: number,
    preferred: number,
    fill: string,
    stroke: number,
    iconUrl?: string,
  ) {
    const size = fit(text, preferred, iconUrl ? 514 : 550);
    const inset = iconUrl ? size * 1.1 : 0;
    const center = 600 + inset / 2;
    const start = center - textWidth(font, text, size) / 2;
    const mark = iconUrl
      ? `<image x="${start - inset}" y="${baseline - size * .78}" width="${
        size * .89
      }" height="${size * .89}" href="${escapeXml(iconUrl)}"/>`
      : "";
    if (!font) {
      return mark +
        `<text x="${center}" y="${baseline}" text-anchor="middle" font-size="${size}" fill="${fill}">${
          escapeXml(text)
        }</text>`;
    }
    let cursor = start;
    const paths = Array.from(text, (character) => {
      const path = font.getPath(character, cursor, baseline, size, {
        kerning: false,
      });
      cursor += advance(font, character, size);
      return path.toPathData(1);
    }).join(" ");
    return mark +
      `<path data-card-text="true" d="${paths}" fill="${fill}" stroke="${fill}" stroke-width="${
        size * stroke / 100
      }" stroke-linejoin="round" />`;
  }

  const titleSize = Math.min(
    ...lines.map((line) => fit(line, stacked ? 53 : 72)),
  );
  const title = lines.map((line, i) =>
    centeredText(
      line,
      (stacked ? 358 : 409) + shift + i * 60,
      titleSize,
      "#102347",
      3.6,
    )
  ).join("\n");
  const avatar = input.avatarDataUrl
    ? `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${
      escapeXml(input.avatarDataUrl)
    }" preserveAspectRatio="xMidYMid slice" clip-path="url(#avatarClip)"/>`
    : centeredText(initial, y + size * .7, size * .57, "#ffffff", 2.2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <title>${HOST_SOCIAL_DESCRIPTION.toUpperCase()}</title>
  <defs>
    <linearGradient id="avatar" x2="0" y2="1">
      <stop stop-color="#6fbaff"/><stop offset=".52" stop-color="#207afa"/><stop offset="1" stop-color="#0545c0"/>
    </linearGradient>
    <clipPath id="avatarClip"><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${
    size * .23
  }"/></clipPath>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="170%">
      <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#103976" flood-opacity=".23"/>
    </filter>
  </defs>
  ${
    frame
      ? `<image width="1200" height="630" href="${escapeXml(frame)}"/>`
      : '<rect width="1200" height="630" fill="#edf6ff"/>'
  }
  <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${
    size * .23
  }" fill="${
    input.avatarDataUrl ? "#fff" : "url(#avatar)"
  }" stroke="white" stroke-width="10" filter="url(#shadow)"/>
  ${avatar}
  ${title}
  ${identity}
</svg>`;
}

function advance(
  font: HostSocialFont | undefined,
  character: string,
  size: number,
) {
  return (font?.getAdvanceWidth(character, size, { kerning: false }) ??
    size * .58) - size * .035;
}

function textWidth(
  font: HostSocialFont | undefined,
  text: string,
  size: number,
) {
  return Array.from(text).reduce(
    (sum, c) => sum + advance(font, c, size),
    size * .035,
  );
}

function normalizedName(value: string): string {
  return normalizedIdentity(value, 80) || "Account host";
}

function normalizedIdentity(
  value: string | null | undefined,
  maxLength: number,
): string | null {
  const normalized = value?.trim().replaceAll(/\s+/g, " ");
  if (!normalized) return null;
  const letters = Array.from(normalized);
  return letters.length > maxLength
    ? `${letters.slice(0, maxLength - 1).join("").trimEnd()}…`
    : normalized;
}

// Prefer whole words. Domain-only names can break at dots or hyphens.
function titleLines(value: string): string[] {
  const letters = Array.from(value);
  if (letters.length <= 20) return [value];
  const space = letters.slice(0, 21).lastIndexOf(" ");
  let cut = space >= 8 ? space : Math.min(23, Math.ceil(letters.length / 2));
  if (space < 8) {
    const breaks = letters.slice(0, 26).flatMap((c, i) =>
      (c === "." || c === "-") && i >= 7 && i < letters.length - 5
        ? [i + 1]
        : []
    );
    cut = breaks.sort((a, b) => Math.abs(a - cut) - Math.abs(b - cut))[0] ??
      cut;
  }
  return [
    letters.slice(0, cut).join("").trim(),
    normalizedIdentity(letters.slice(cut).join(""), 31)!,
  ];
}

function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
