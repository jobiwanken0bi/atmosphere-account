import { useT } from "../i18n/mod.ts";
import { Photo, Reactions, Status } from "./SocialMoments.tsx";
import ContentVisualIcon from "./icons/ContentVisualIcon.tsx";

export default function CrossPollination() {
  const { social, crossPollination: t } = useT();
  const views = [
    { name: "feed", icon: "feed", label: social.feed },
    { name: "album", icon: "gallery", label: social.photos },
    { name: "journal", icon: "blog", label: social.journal },
  ] as const;
  return (
    <section class="section flow-section">
      <div class="flow-story">
        <h2 class="text-section">{t.heading}</h2>
        <p class="text-body">{t.intro}</p>
        <p class="text-body-sm">{t.footnote}</p>
      </div>
      {
        /* Native radios let keyboard and touch users change the view before
          scripts load. They never create a post or contact a real app. */
      }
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
        <div class="post-screen">
          <div class="post-feed">
            <Status />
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
            <Status />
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
            <Status />
            <div role="img" aria-label={social.photoAlt}>
              <Photo scene="surf" />
            </div>
            <span>{social.caption}</span>
          </div>
        </div>
      </fieldset>
    </section>
  );
}
