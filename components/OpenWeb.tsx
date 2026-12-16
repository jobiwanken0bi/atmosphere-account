import { useT } from "../i18n/mod.ts";

function BlockedProfile({ handle }: { handle: "zuck" | "elonmusk" }) {
  const t = useT().openWeb;
  const portrait = handle === "zuck" ? "zuck" : "musk";
  return (
    <div class={`blocked-profile ${portrait}-profile`}>
      <div class="blocked-portrait">
        <img
          src={`/assets/${portrait}-portrait.webp`}
          alt=""
          width="320"
          height="320"
          loading="lazy"
        />
      </div>
      <span class="blocked-handle">
        @{handle}
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            fill="#1185fa"
            d="m12 0 3.1 2.46 3.95-.17 1.07 3.8 3.3 2.2L22 12l1.42 3.71-3.3 2.2-1.07 3.8-3.95-.17L12 24l-3.1-2.46-3.95.17-1.07-3.8-3.3-2.2L2 12 .58 8.29l3.3-2.2 1.07-3.8 3.95.17Z"
          />
          <path d="m7 12 3.25 3.25L17 8.5" stroke="white" stroke-width="2.7" />
        </svg>
      </span>
      <span class="blocked-label">{t.blocked}</span>
    </div>
  );
}

export default function OpenWeb() {
  const t = useT().openWeb;
  return (
    <section class="section open-web" id="open-web">
      <div class="open-web-art" role="img" aria-label={t.art}>
        <BlockedProfile handle="zuck" />
        <span class="pixel-art ad-bin" aria-hidden="true" data-sticker />
        <span class="winged-heart" data-sticker />
        <BlockedProfile handle="elonmusk" />
      </div>
      <h2 class="text-section">{t.heading()}</h2>
      <p class="text-body">{t.problem}</p>
      <p class="text-body">{t.alternative()}</p>
    </section>
  );
}
