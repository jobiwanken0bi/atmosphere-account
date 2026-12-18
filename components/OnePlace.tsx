import SkyFrame from "./SkyFrame.tsx";
import AppWave from "./AppWave.tsx";
import { useT } from "../i18n/mod.ts";
import Trinket from "./Trinket.tsx";
import ContentVisualIcon, {
  type ContentVisualIconName,
} from "./icons/ContentVisualIcon.tsx";

const icons: ContentVisualIconName[] = [
  "post",
  "like",
  "follow",
  "comment",
  "list",
  "video",
  "photo",
  "blog",
  "review",
];
const privateIcons: ContentVisualIconName[] = ["bookmark", "pen", "receipt"];

export default function OnePlace() {
  const t = useT().onePlace;
  const privateKinds = t.privateItems.map((item, i) => (
    <>
      <ContentVisualIcon name={privateIcons[i] ?? "new"} /> {item}
      <ContentVisualIcon class="kind-lock" name="lock" />
      <span class="sr-only">{t.keepPrivate}</span>
    </>
  ));
  return (
    <section id="apps" class="section sky-window one-place">
      <SkyFrame />
      <div class="apps-body">
        <Trinket name="disc" />
        <Trinket name="mind-blown" />
        <div class="one-place-copy">
          <h2 class="text-section">{t.heading}</h2>
          <p class="text-body">{t.body}</p>
        </div>
        <AppWave />
        <ul class="post-kinds">
          {t.items.map((item, i) => (
            <li key={item}>
              <ContentVisualIcon name={icons[i] ?? "new"} /> {item}
            </li>
          ))}
          {privateKinds.slice(0, -1).map((kind, i) => (
            <li key={t.privateItems[i]}>{kind}</li>
          ))}
          {/* Wrap the last two together, keeping them distinct for screen readers. */}
          <li class="kind-pair" role="none">
            <span role="listitem">{privateKinds.at(-1)}</span>
            <span role="listitem" class="next-kind" data-sticker="repeat">
              <ContentVisualIcon name="new" />
              <span class="sr-only">{t.next}</span>
              <span class="idea-window" aria-hidden="true">
                <span class="idea-reel">
                  {[t.next, ...t.ideas, t.next].map((idea, i) => (
                    <span key={i}>{idea}</span>
                  ))}
                </span>
              </span>
            </span>
          </li>
        </ul>
        <p class="text-body-sm">
          {t.note(
            <span class="note-lock" role="img" aria-label={t.padlock}>
              <ContentVisualIcon name="lock" />
            </span>,
          )}
        </p>
      </div>
    </section>
  );
}
