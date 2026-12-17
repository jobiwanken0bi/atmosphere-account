import { asset } from "fresh/runtime";
import { useT } from "../i18n/mod.ts";
import Trinket, { type TrinketName } from "./Trinket.tsx";

// Someone in the margin has thoughts about these answers.
const beside: Partial<Record<string, TrinketName>> = {
  private: "orlok-watching",
  encryption: "math",
  shutdown: "big-brain",
  crypto: "nope",
  catch: "eight-ball",
};

export default function Faq() {
  const t = useT().faq;
  return (
    <section class="section faq" id="faq">
      <div class="faq-head">
        <div class="faq-title">
          <h2 class="text-section">{t.heading}</h2>
          <p class="text-body">{t.intro}</p>
        </div>
        <div
          class="heckler"
          role="img"
          aria-label={t.heckler}
          data-sticker="repeat"
        >
          <span class="chat">{t.heckle}</span>
          <span class="heckler-stage">
            <img
              src={asset("/assets/ducreux.avif")}
              width="440"
              height="437"
              alt=""
              loading="lazy"
              decoding="async"
            />
          </span>
        </div>
      </div>
      <div class="faq-list">
        {t.items.map(({ id, question, answer }, i) => (
          <div key={id} class="faq-row">
            <details
              id={`faq-${id}`}
              class="faq-item"
              open={i === 0}
            >
              <summary>
                <h3>{question}</h3>
                <span class="faq-toggle" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.6"
                    stroke-linecap="round"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
              </summary>
              <div class="faq-answer">
                <p class="text-body">{answer()}</p>
              </div>
            </details>
            {beside[id] && <Trinket name={beside[id]} />}
          </div>
        ))}
      </div>
    </section>
  );
}
