import type { HostKind } from "../../lib/host-catalog.ts";
import { appImageUrl, smallAvatarUrl } from "../../lib/media.ts";

// A host without a logo still gets a proper icon: a color that's always the
// same for that host, and a picture of what kind of place it is.
const TINTS = [
  "#3c78c9",
  "#2f8f86",
  "#4b9448",
  "#8a63c9",
  "#c2558a",
  "#c4513f",
  "#c07a22",
  "#5a6f94",
  "#2b88b5",
  "#8b6a4c",
];

const PICTURES: Record<HostKind, string> = {
  app:
    "M4.5 3h5A1.5 1.5 0 0 1 11 4.5v5A1.5 1.5 0 0 1 9.5 11h-5A1.5 1.5 0 0 1 3 9.5v-5A1.5 1.5 0 0 1 4.5 3Zm10 0h5A1.5 1.5 0 0 1 21 4.5v5a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 13 9.5v-5A1.5 1.5 0 0 1 14.5 3Zm-10 10h5a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 9.5 21h-5A1.5 1.5 0 0 1 3 19.5v-5A1.5 1.5 0 0 1 4.5 13Zm10 0h5a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5h-5a1.5 1.5 0 0 1-1.5-1.5v-5a1.5 1.5 0 0 1 1.5-1.5Z",
  community:
    "M12 4a3.7 3.7 0 1 1 0 7.4A3.7 3.7 0 0 1 12 4ZM4.8 6.5a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4Zm14.4 0a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4ZM12 12.6c3.6 0 6 2.2 6 5.4v1.5H6V18c0-3.2 2.4-5.4 6-5.4ZM4.8 13c.7 0 1.3.1 1.9.3A7.3 7.3 0 0 0 4.5 18v.2H1v-1.5C1 14.5 2.5 13 4.8 13Zm14.4 0c2.3 0 3.8 1.5 3.8 3.7v1.5h-3.5V18a7.3 7.3 0 0 0-2.2-4.7c.6-.2 1.2-.3 1.9-.3Z",
  general:
    "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm-1 2.3C9.4 5.2 8.2 7.2 7.7 9.8H11V4.3Zm2 0v5.5h3.3c-.5-2.6-1.7-4.6-3.3-5.5ZM8 4.9a8.2 8.2 0 0 0-3.7 4.9h1.4c.4-1.9 1.2-3.6 2.3-4.9Zm8 0c1.1 1.3 1.9 3 2.3 4.9h1.4A8.2 8.2 0 0 0 16 4.9ZM4 11.8v.4c0 .7.1 1.4.3 2h1.4a14 14 0 0 1-.1-2.4H4Zm3.6 0c0 .8 0 1.6.1 2.4H11v-2.4H7.6Zm5.4 0v2.4h3.3c.1-.8.1-1.6.1-2.4H13Zm5.4 0c0 .8 0 1.6-.1 2.4h1.4a8 8 0 0 0 .3-2.4h-1.6ZM8 19.1a12 12 0 0 1-2.2-2.9H5.1A8 8 0 0 0 8 19.1Zm3 .6v-3.5H8.2c.6 1.7 1.6 2.9 2.8 3.5Zm2 0c1.2-.6 2.2-1.8 2.8-3.5H13v3.5Zm3-.6a8 8 0 0 0 2.9-2.9h-.7a12 12 0 0 1-2.2 2.9Z",
  organization:
    "M5 2.5h9v19H5v-19Zm2 3V8h2V5.5H7Zm3.5 0V8h2V5.5h-2ZM7 10v2.5h2V10H7Zm3.5 0v2.5h2V10h-2ZM7 14.5V17h2v-2.5H7Zm3.5 0V17h2v-2.5h-2Zm5-6H20v13h-4.5v-13Zm1.3 2.5v2h2v-2h-2Zm0 4v2h2v-2h-2Z",
  personal:
    "M12 2.6 1.8 11.8h2.9v9.2h5.1v-6h4.4v6h5.1v-9.2h2.9L19 8.8V4.2h-2.6v2.3L12 2.6Z",
  test:
    "M8.5 2h7v2h-1v5.3l5 8.9c1 1.8-.2 3.8-2.2 3.8H6.7c-2 0-3.2-2-2.2-3.8l5-8.9V4h-1V2Zm3 2v5.9L8.3 15.5h7.4L12.5 9.9V4h-1Z",
};
const SERVER =
  "M4 4h16a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm0 8.5h16a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5.5a1 1 0 0 1 1-1ZM6 6.7v2h2v-2H6Zm3.5 0v2h2v-2h-2ZM6 15.2v2h2v-2H6Zm3.5 0v2h2v-2h-2Z";

function tintFor(host: string): string {
  let sum = 7;
  for (const letter of host) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  return TINTS[sum % TINTS.length];
}

/** Drawn on the server and in the browser, so it's told everything it needs. */
export default function HostPicture(
  { host, kind, pictures, size, lazy = false, small = false }: {
    host: string;
    kind?: HostKind;
    /** The best one first, then what to try if that won't load. */
    pictures: string[];
    size?: string;
    /** For the ones further down a long list. */
    lazy?: boolean;
    /** For lists, where a picture made for a whole page is far too big. */
    small?: boolean;
  },
) {
  const [picture, ...spares] = pictures.map((url) => {
    const image = appImageUrl(url, "icon");
    return small && image ? smallAvatarUrl(image) : image;
  });
  return (
    <span
      class="app-icon host-mark"
      style={{ "--tint": tintFor(host), "--s": size }}
      data-initial={kind ?? "server"}
      aria-hidden="true"
    >
      {/* Only shows if the logo can't load. See kit.css. */}
      <svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd">
        <path d={kind ? PICTURES[kind] : SERVER} />
      </svg>
      {picture && (
        <img
          src={picture}
          // If one won't load, static/account-images.js tries the next.
          data-spares={spares.join(" ") || undefined}
          alt=""
          loading={lazy ? "lazy" : "eager"}
          decoding={lazy ? "async" : "sync"}
          width={64}
          height={64}
        />
      )}
    </span>
  );
}
