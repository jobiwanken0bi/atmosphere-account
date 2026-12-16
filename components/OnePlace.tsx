import AppWave from "./AppWave.tsx";
import { useT } from "../i18n/mod.ts";
import ContentVisualIcon, {
  type ContentVisualIconName,
} from "./icons/ContentVisualIcon.tsx";

const onePlaceIcons: ContentVisualIconName[] = [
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

export default function OnePlace() {
  const t = useT().onePlace;
  return (
    <section id="apps" class="section one-place">
      <div class="one-place-copy">
        <h2 class="text-section">{t.heading}</h2>
        <p class="text-body">{t.body}</p>
      </div>
      <AppWave />
      <div class="post-kinds">
        {t.items.map((item, index) => (
          <span key={item}>
            <ContentVisualIcon name={onePlaceIcons[index] ?? "new"} /> {item}
          </span>
        ))}
        <span>{t.moreTag}</span>
      </div>
      <p class="text-body-sm">{t.examplesLabel}</p>
    </section>
  );
}
