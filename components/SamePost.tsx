import { useT } from "../i18n/mod.ts";
import { Photo, Reactions, type Snapshot, Status } from "./SocialMoments.tsx";
import Trinket from "./Trinket.tsx";
import DemoApp from "./DemoApp.tsx";
import ContentVisualIcon from "./icons/ContentVisualIcon.tsx";

// Each app has its own layout, and its own fan surfing along the corner.
const apps = [
  { name: "feed", label: "feed", rider: "surf-dog" },
  { name: "album", label: "photos", rider: "surf-pc" },
  { name: "journal", label: "journal", rider: "keyboard-cat" },
] as const;

function Look({ look, scene }: { look: string; scene: Snapshot }) {
  return (
    <span class={`look look-${look}`}>
      <Photo scene={scene} />
    </span>
  );
}

/** Photos are only one thing to post. The last spot is for whatever nobody has
 * thought of yet. */
function AnyPost() {
  const t = useT().samePost;
  const set = (
    <span class="parade-set">
      <Look look="print" scene="cat" />
      <span class="look look-take">{t.take}</span>
      <Look look="clip" scene="surf" />
      <span class="look look-song">
        <Photo scene="show" />
        <span class="music-bars">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      </span>
      <span class="look look-review">
        <span>★★★★★</span>
        <i />
        <i />
      </span>
      <Look look="stamp" scene="flowers" />
      <span class="look look-event">
        <b>{t.event[0]}</b>
        <span>{t.event[1]}</span>
      </span>
      <Look look="story" scene="portrait" />
      <Look look="page" scene="flowers" />
      <Look look="pin" scene="surf" />
      <span class="look look-next">
        <ContentVisualIcon name="new" />
      </span>
    </span>
  );
  return (
    <div class="parade" aria-hidden="true">
      <span class="parade-track">
        {set}
        {set}
      </span>
    </div>
  );
}

/** One idea: what you post isn't stuck in the app you posted it from. Who can
 * see it is the next section's job. */
export default function SamePost() {
  const { social, samePost: t } = useT();
  return (
    <section class="section post-section" id="same-post">
      <div class="post-story">
        <h2 class="text-section">{t.heading}</h2>
        <p class="text-body">{t.intro}</p>
        <AnyPost />
      </div>
      <fieldset class="post-preview">
        <legend class="sr-only">{t.heading}</legend>
        <div class="view-choices">
          {apps.map(({ name, label }, i) => (
            <label key={name}>
              <input
                type="radio"
                name="post-view"
                id={`view-${name}`}
                value={name}
                checked={i === 0}
              />
              <DemoApp name={label} />
              {social[label]}
            </label>
          ))}
        </div>
        <div class="view-captions text-body-sm">
          {apps.map(({ name }) => (
            <span key={name} data-caption={name}>{t.captions[name]}</span>
          ))}
        </div>
        <div class="post-stage">
          <div class="post-screen" aria-live="polite">
            <div class="post-feed">
              <div class="post-author">
                <Status />
              </div>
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
              <div class="post-author">
                <Status />
              </div>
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
              <div class="post-author">
                <Status />
              </div>
              <div role="img" aria-label={social.photoAlt}>
                <Photo scene="surf" />
              </div>
              <span>{social.caption}</span>
            </div>
          </div>
          <div class="riders" aria-hidden="true">
            {apps.map(({ name, rider }) => (
              <span key={name} data-caption={name}>
                <Trinket name={rider} />
              </span>
            ))}
          </div>
        </div>
      </fieldset>
    </section>
  );
}
