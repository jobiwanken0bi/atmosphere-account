import { useT } from "../i18n/mod.ts";
import { HeroMoments } from "./SocialMoments.tsx";

export default function Hero() {
  const t = useT();
  return (
    <section class="hero">
      <div class="hero-sky" aria-hidden="true">
        <img
          src="/assets/clouds.avif"
          width="1392"
          height="928"
          fetchPriority="high"
          alt=""
        />
      </div>
      <HeroMoments />
      <div class="hero-story">
        <p class="hero-eyebrow">{t.hero.eyebrow}</p>
        <h1 class="text-hero">{t.hero.headline()}</h1>
        <p class="hero-subhead">{t.hero.subhead}</p>
        <a class="scroll-indicator" href="#about">
          {t.hero.learn}
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M12 4v16M5 13l7 7 7-7" />
          </svg>
        </a>
      </div>
    </section>
  );
}
