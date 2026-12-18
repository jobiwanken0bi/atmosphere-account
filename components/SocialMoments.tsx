import { useT } from "../i18n/mod.ts";
import Trinket from "./Trinket.tsx";
import ContentVisualIcon from "./icons/ContentVisualIcon.tsx";

// Each example uses the same six fictional snapshots. One small image sheet
// keeps the page independent of session data and third-party media hosts.
export type Snapshot = "portrait" | "dog" | "show" | "flowers" | "surf" | "cat";

export function Photo({ scene }: { scene: Snapshot }) {
  return <span class={`snapshot shot-${scene}`} aria-hidden="true" />;
}

export function Friends() {
  return (
    <span class="friend-faces" aria-hidden="true">
      <Photo scene="cat" />
      <Photo scene="flowers" />
      <Photo scene="dog" />
    </span>
  );
}

export function Status() {
  const t = useT().social;
  return (
    <span class="social-author">
      <Photo scene="portrait" />
      <span>{t.handle}</span>
    </span>
  );
}

export function Reactions({ replies = "6", likes = "24" }) {
  return (
    <span class="social-reactions" aria-hidden="true">
      <ContentVisualIcon name="comment" /> {replies}
      <ContentVisualIcon name="like" /> {likes}
      <ContentVisualIcon name="bookmark" />
    </span>
  );
}

export function NowPlaying() {
  const t = useT().social;
  return (
    <div class="music-note" aria-hidden="true">
      <Photo scene="show" />
      <span class="record-label">
        <span>{t.playing}</span>
        <strong>{t.track}</strong>
      </span>
      <span class="music-bars">
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}

export function HeroMoments() {
  const t = useT().social;
  return (
    <div class="moments">
      <div aria-hidden="true">
        <div class="moment photo-post">
          <Status />
          <span class="dog-snap">
            <Photo scene="dog" />
            <span class="deal-shades" data-sticker />
          </span>
          <Reactions />
          <span class="heart-count">
            <ContentVisualIcon name="like" /> 24
          </span>
        </div>
        <div class="moment messages">
          <span class="chat from-them">{t.found}</span>
          <span class="chat from-you" data-sticker>{t.hi}</span>
          <span class="chat from-them typing">
            <i />
            <i />
            <i />
          </span>
        </div>
        <div class="moment profile-mini">
          <Photo scene="flowers" />
          <Photo scene="portrait" />
          <b>
            {t.name}
            <i class="presence" />
          </b>
          <span>{t.handle}</span>
          <div class="friend-note">
            <Friends />
            <span>{t.followed}</span>
          </div>
        </div>
        <span class="hero-reactions">
          <span class="moment heart-orb" data-loop>
            <ContentVisualIcon name="like" />
          </span>
          <Trinket name="smiley" />
          <span class="moment chat-orb" data-loop>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 4h8a4.5 4.5 0 0 1 4.5 4.5v4A4.5 4.5 0 0 1 16 17h-5l-5 4v-4.5a4.5 4.5 0 0 1-2.5-4v-4A4.5 4.5 0 0 1 8 4Z" />
              <circle cx="7.6" cy="11" r="1.5" />
              <circle cx="12" cy="11" r="1.5" />
              <circle cx="16.4" cy="11" r="1.5" />
            </svg>
          </span>
        </span>
        <Trinket name="glitter" />
        <span class="moment sticky-note">{t.away}</span>
        <Trinket name="anime-eyes" />
        <div class="moment wall-post">
          <Status />
          <span>{t.post}</span>
          <Reactions replies="312" likes="4.8K" />
        </div>
        <div class="moment beach-post">
          <Photo scene="surf" />
          <span>{t.caption}</span>
        </div>
        <Trinket name="multipail" />
        <span class="moment rainbow-wheel" data-sticker />
        <div class="moment pocket-phone" data-loop>
          <span class="phone-art">
            <i class="phone-strip" />
          </span>
        </div>
        <div class="moment world-mail" data-loop />
        <div class="moment player">
          <NowPlaying />
          <span class="maxwell" data-loop />
        </div>
      </div>
    </div>
  );
}
