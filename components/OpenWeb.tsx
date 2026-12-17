import { asset } from "fresh/runtime";
import { useT } from "../i18n/mod.ts";
import Trinket from "./Trinket.tsx";

export default function OpenWeb() {
  const t = useT().openWeb;
  return (
    <section class="section open-web" id="open-web">
      <div class="open-web-art" role="img" aria-label={t.art}>
        <div class="reaction-photo human-check">
          <div class="reaction-crop">
            <img
              src={asset("/assets/zuck-portrait.avif")}
              alt=""
              width={960}
              height={633}
              loading="lazy"
              decoding="async"
            />
          </div>
          <span class="robot-check">
            <span class="failed-check" />
            {t.robot}
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2a10 10 0 0 1 7.5 3.38L22 3v8h-8l2.72-2.72A6 6 0 0 0 6.1 11H2A10 10 0 0 1 12 2Z" />
              <path
                d="M12 22a10 10 0 0 1-7.5-3.38L2 21v-8h8l-2.72 2.72A6 6 0 0 0 17.9 13H22a10 10 0 0 1-10 9Z"
                opacity=".68"
              />
            </svg>
          </span>
        </div>
        <span class="chat from-them senator">{t.senator}</span>
        <Trinket name="not-cool" />
        <span class="pixel-art exit-sign" aria-hidden="true" data-sticker />
        <span class="winged-heart" data-sticker="repeat" />
        <div class="reaction-photo group-bid">
          <div class="reaction-crop">
            <img
              src={asset("/assets/musk-portrait.avif")}
              alt=""
              width={500}
              height={498}
              loading="lazy"
              decoding="async"
            />
          </div>
          <span class="bid-thread">
            <span class="chat from-them">{t.offer}</span>
            <span class="chat from-you">{t.reply}</span>
            <img
              class="reply-sticker"
              src={asset("/assets/side-eye.avif")}
              alt=""
              width={288}
              height={288}
              loading="lazy"
              decoding="async"
            />
          </span>
        </div>
      </div>
      <h2 class="text-section">{t.heading()}</h2>
      <p class="text-body">{t.problem}</p>
      <p class="text-body">{t.alternative()}</p>
    </section>
  );
}
