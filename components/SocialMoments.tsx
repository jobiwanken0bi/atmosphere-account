import { useT } from "../i18n/mod.ts";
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

export function Reactions() {
  return (
    <span class="social-reactions" aria-hidden="true">
      <ContentVisualIcon name="comment" /> 6
      <ContentVisualIcon name="like" /> 24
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
          <span class="chat from-you">{t.hi}</span>
          <span class="rainbow-wheel" data-sticker />
        </div>
        <div class="moment profile-mini">
          <Photo scene="flowers" />
          <Photo scene="portrait" />
          <b>
            {t.name}
            <i class="presence" />
          </b>
          <span>{t.handle}</span>
        </div>
        <div class="moment wall-post">
          <Status />
          <span>{t.post}</span>
          <Reactions />
        </div>
        <div class="moment beach-post">
          <Photo scene="surf" />
          <span>{t.caption}</span>
        </div>
        <div class="moment friend-note">
          <Friends />
          <span>{t.followed}</span>
        </div>
        <span class="moment typing">
          <i />
          <i />
          <i />
        </span>
        <span class="moment pocket-phone" data-sticker />
        <span class="moment text-face grin">{"{ ^-^ }"}</span>
        <span class="moment text-face side-eye">(¬_¬)</span>
        <span class="moment text-face shrug">¯\_(ツ)_/¯</span>
      </div>
      <div class="moment player">
        <NowPlaying />
        <label class="maxwell" data-loop>
          <input type="checkbox" class="sr-only" aria-label={t.pauseMaxwell} />
        </label>
      </div>
    </div>
  );
}
