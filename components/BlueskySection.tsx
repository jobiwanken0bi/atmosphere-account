import SkyFrame from "./SkyFrame.tsx";
import { asset } from "fresh/runtime";
import { useT } from "../i18n/mod.ts";
import HostHandleDemo from "./HostHandleDemo.tsx";
import SignInFilm from "./SignInFilm.tsx";
import { Photo } from "./SocialMoments.tsx";
import Trinket from "./Trinket.tsx";
import ContentVisualIcon from "./icons/ContentVisualIcon.tsx";

function BlueskyIcon() {
  return (
    <svg
      class="provider-bluesky-icon"
      width="18"
      height="18"
      viewBox="0 0 600 530"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M135.72 44.03C202.216 93.951 273.74 195.17 300 249.49C326.26 195.17 397.784 93.951 464.28 44.03C512.378 8.502 588 -22.418 588 69.85C588 90.97 576.42 192.07 570 213.89C548.2 284.29 472.94 303.23 405.91 292.28C521.44 315.16 549.46 397.65 489.46 480.13C377.23 634.08 316.03 475.75 302.29 436.08C300.83 431.89 300.16 429.94 300 429.94C299.84 429.94 299.17 431.89 297.71 436.08C283.97 475.76 222.77 634.08 110.54 480.13C50.54 397.65 78.56 315.16 194.09 292.28C127.06 303.23 51.8 284.29 30 213.89C23.58 192.07 12 90.97 12 69.85C12 -22.418 87.622 8.502 135.72 44.03Z" />
    </svg>
  );
}

function AppProfile() {
  const { handle } = useT().social;
  return (
    <div class="app-profile" data-sticker="repeat">
      <div class="signup-profile">
        <Photo scene="portrait" />
        <span>{handle}</span>
      </div>
      <div class="butterfly-tile shine">
        <BlueskyIcon />
      </div>
      <span class="heart-count">
        <ContentVisualIcon name="like" /> 1
      </span>
    </div>
  );
}

function SharedHost() {
  return (
    <div class="shared-host" data-sticker="repeat">
      <svg
        viewBox="0 0 220 115"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-dasharray="1 5"
      >
        <path d="M32 34 V51 Q32 78 68 78 M110 20 V55 M188 34 V51 Q188 78 152 78" />
      </svg>
      <Photo scene="cat" />
      <Photo scene="portrait" />
      <Photo scene="dog" />
      <img
        src={asset("/assets/host-cloud.avif")}
        width="384"
        height="248"
        alt=""
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}

function HomeServer() {
  const { note } = useT().providers.selfHost;
  return (
    <div class="home-server" data-sticker="repeat">
      <img
        src={asset("/assets/host-server.avif")}
        width="384"
        height="288"
        alt=""
        loading="lazy"
        decoding="async"
      />
      <span class="server-note">{note}</span>
      <div class="server-terminal">
        <i class="window-lights" />
        <svg
          viewBox="0 0 60 32"
          fill="none"
          stroke="currentColor"
          stroke-width="5"
          stroke-linejoin="round"
          stroke-linecap="round"
        >
          <path d="M9 5 21 16 9 27" />
          <path d="M30 27 H48" />
        </svg>
      </div>
    </div>
  );
}

export default function BlueskySection() {
  const t = useT();
  const handleExplainer = t.providers.handleExplainer;
  const blueskyLink = (
    <a
      href="https://bsky.app"
      target="_blank"
      rel="noopener noreferrer"
      class="provider-bluesky-icon-link"
      aria-label={t.providers.apps.blueskyAriaLabel}
    >
      <BlueskyIcon />
    </a>
  );

  return (
    <section class="section sky-window providers" id="account-hosts">
      <SkyFrame />
      <Trinket name="neighborhood" />
      <Trinket name="nice" />
      <div class="container">
        <div class="provider-welcome">
          <div>
            <h2 class="text-section">{t.providers.heading}</h2>
            <p class="text-body provider-intro">
              {t.providers.intro()}
            </p>
          </div>
          <SignInFilm />
        </div>

        <div class="provider-grid">
          <div class="glass provider-card">
            <div class="provider-card-badge font-mono">
              {t.providers.apps.badge}
            </div>
            <div class="feature-visual" aria-hidden="true">
              <AppProfile />
            </div>
            <h3 class="provider-name">{t.providers.apps.name}</h3>
            <p class="text-body-sm">{t.providers.apps.body(blueskyLink)}</p>
          </div>

          <div class="glass provider-card">
            <div class="feature-visual" aria-hidden="true">
              <SharedHost />
            </div>
            <h3 class="provider-name">{t.providers.independent.name}</h3>
            <p class="text-body-sm">{t.providers.independent.body}</p>
          </div>

          <div class="glass provider-card">
            <Trinket name="cross-stitch" />
            <div class="feature-visual" aria-hidden="true">
              <HomeServer />
            </div>
            <h3 class="provider-name">{t.providers.selfHost.name}</h3>
            <p class="text-body-sm">{t.providers.selfHost.body}</p>
          </div>
        </div>

        <div class="host-handle-explainer glass" id="handle-preview">
          {/* Moving day. */}
          <div class="road" aria-hidden="true">
            <div class="drive">
              <Trinket name="moving-truck" />
            </div>
          </div>
          <div class="host-handle-explainer-copy">
            <p class="text-eyebrow">{handleExplainer.eyebrow}</p>
            <p class="text-body-sm">{handleExplainer.body}</p>
          </div>

          <HostHandleDemo />
        </div>

        <p class="text-body-sm provider-note">
          {t.providers.footnote}
        </p>
        <div class="home-section-cta-row">
          <a
            href="/hosts"
            class="gel home-section-cta-button"
          >
            {t.providers.exploreHosts}
            <svg
              class="home-explore-cta-arrow"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </a>
        </div>
      </div>
    </section>
  );
}
