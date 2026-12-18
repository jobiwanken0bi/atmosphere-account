import SkyFrame from "./SkyFrame.tsx";
import { useT } from "../i18n/mod.ts";
import BskyIcon from "./icons/BskyIcon.tsx";
import { Friends, Photo } from "./SocialMoments.tsx";
import Trinket from "./Trinket.tsx";

function Profile() {
  const t = useT().social;
  return (
    <div class="profile-example" aria-hidden="true">
      <div class="profile-banner">
        <Photo scene="surf" />
      </div>
      <div class="profile-body">
        <Photo scene="portrait" />
        <Friends />
        <div class="profile-display">
          {t.name} <i class="presence" />
        </div>
        <div class="profile-handle">{t.handle}</div>
        <div class="profile-bio">{t.bio}</div>
        <span class="profile-stats">
          <span>
            <b>342</b> {t.followers}
          </span>
          <span>
            <b>147</b> {t.following}
          </span>
        </span>
        <div class="profile-album">
          <Photo scene="dog" />
          <Photo scene="show" />
          <Photo scene="flowers" />
        </div>
      </div>
      <span class="morpho" data-sticker="repeat">
        <i />
      </span>
      <span class="chat profile-sticker">{t.shared} ✨</span>
    </div>
  );
}

export default function WhatIsAtmosphere() {
  const t = useT();
  const blueskyIcon = (
    <span class="what-is-bluesky-icon" aria-hidden="true">
      <BskyIcon class="what-is-bluesky-icon-svg" />
    </span>
  );
  return (
    <section id="about" class="section sky-window about">
      <SkyFrame />
      <div class="about-copy">
        <h2 class="text-section">{t.whatIs.heading}</h2>
        {t.whatIs.paragraphs.map((render, i) => (
          <p key={i} class="text-body">
            {render()}
            {i === 0 && <>{" "}{t.whatIs.blueskyNote(blueskyIcon)}</>}
          </p>
        ))}
      </div>
      <Profile />
      <Trinket name="wait-what" />
    </section>
  );
}
