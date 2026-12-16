import { useT } from "../i18n/mod.ts";
import { Photo, Reactions, Status } from "./SocialMoments.tsx";
import ContentVisualIcon from "./icons/ContentVisualIcon.tsx";

function PostAuthor() {
  const t = useT().crossPollination;
  return (
    <div class="post-author">
      <Status />
      <span class="audience-badge public-badge">
        <ContentVisualIcon name="globe" />
        {t.public}
      </span>
      <span class="audience-badge club-badge">
        <ContentVisualIcon name="people" />
        {t.club}
      </span>
    </div>
  );
}

export default function CrossPollination() {
  const { social, crossPollination: t } = useT();
  const groupsLink = (
    <a
      class="groups-link"
      href="https://atmospheregroups.org/"
      rel="noreferrer"
    >
      {t.groups}
      <svg
        width="14"
        height="14"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M3.5 12.5 12 4M4 4h8v8" />
      </svg>
    </a>
  );
  const views = [
    { name: "feed", icon: "feed", label: social.feed },
    { name: "album", icon: "gallery", label: social.photos },
    { name: "journal", icon: "blog", label: social.journal },
  ] as const;
  return (
    <section class="section flow-section" id="sharing">
      <div class="flow-story">
        <h2 class="text-section">{t.heading}</h2>
        <p class="text-body">{t.intro(groupsLink)}</p>
        {
          /* Both choices are hypothetical. Nothing is sent to an app or changed
            on an account, and the whole example works before scripts load. */
        }
        <fieldset class="audience-preview">
          <legend>{t.audience}</legend>
          <div class="view-choices">
            <label>
              <input
                type="radio"
                name="share-in"
                value="public"
                checked
                aria-describedby="public-note"
              />
              <ContentVisualIcon name="globe" />
              {t.public}
            </label>
            <label>
              <input
                type="radio"
                name="share-in"
                value="club"
                aria-describedby="club-note"
              />
              <ContentVisualIcon name="people" />
              {t.club}
            </label>
          </div>
          <div class="audience-notes text-body-sm">
            <span id="public-note">{t.publicNote}</span>
            <span id="club-note">{t.clubNote}</span>
          </div>
        </fieldset>
        <details class="space-privacy">
          <summary>{t.privacy}</summary>
          <p class="text-body-sm">{t.privacyNote()}</p>
          <p class="text-body-sm">{t.personal}</p>
        </details>
      </div>
      <fieldset class="post-preview">
        <legend>{social.views}</legend>
        <div class="view-choices">
          {views.map(({ name, icon, label }, i) => (
            <label key={name}>
              <input
                type="radio"
                name="post-view"
                value={name}
                checked={i === 0}
              />
              <ContentVisualIcon name={icon} />
              {label}
            </label>
          ))}
        </div>
        <div class="post-screen" aria-live="polite" aria-atomic="true">
          <span
            class="pixel-art instant-camera"
            data-sticker="repeat"
            aria-hidden="true"
          />
          <div class="post-feed">
            <PostAuthor />
            <span>{social.caption}</span>
            <div role="img" aria-label={social.photoAlt}>
              <Photo scene="surf" />
            </div>
            <Reactions />
            <span class="post-reply">
              <Photo scene="cat" />
              {social.reply}
            </span>
          </div>
          <div class="post-album">
            <strong>{social.album}</strong>
            <PostAuthor />
            <div class="album-grid">
              <div role="img" aria-label={social.photoAlt}>
                <Photo scene="surf" />
              </div>
              <Photo scene="dog" />
              <Photo scene="flowers" />
              <Photo scene="show" />
              <Photo scene="portrait" />
              <Photo scene="cat" />
            </div>
          </div>
          <div class="post-journal">
            <strong>{social.title}</strong>
            <PostAuthor />
            <div role="img" aria-label={social.photoAlt}>
              <Photo scene="surf" />
            </div>
            <span>{social.caption}</span>
          </div>
          <div class="post-unavailable">
            <span class="empty-journal" aria-hidden="true">
              <ContentVisualIcon name="blog" />
            </span>
            <strong>{t.unavailable}</strong>
            <p>{t.reason}</p>
          </div>
        </div>
      </fieldset>
    </section>
  );
}
