import { asset } from "fresh/runtime";

/** The made-up apps in the sharing sections. */
export type DemoAppName = "feed" | "photos" | "journal" | "nosy";

/** Drawn like early iPhone icons: a picture of the thing, filling the tile. */
export default function DemoApp({ name }: { name: DemoAppName }) {
  return (
    <span class="app-icon" aria-hidden="true">
      <img
        src={asset(`/assets/apps/${name}.avif`)}
        width="160"
        height="160"
        alt=""
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}
