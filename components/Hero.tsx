import { useT } from "../i18n/mod.ts";
import { HeroMoments } from "./SocialMoments.tsx";
import Sky from "./Sky.tsx";
import Trinket from "./Trinket.tsx";

export default function Hero() {
  const t = useT();
  return (
    <section class="hero">
      <Sky />
      <HeroMoments />
      <div class="hero-story">
        <h1 class="text-hero">{t.hero.headline()}</h1>
        <p class="hero-subhead">{t.hero.subhead}</p>
        <div class="hero-cta">
          <span>
            <a class="gel gel-silver hero-create" href="/signin?mode=create">
              {t.hero.create}
            </a>
            <Trinket name="pointer" />
          </span>
          <a class="gel scroll-indicator" href="#about">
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
      </div>
    </section>
  );
}
