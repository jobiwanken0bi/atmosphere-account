import { useT } from "../i18n/mod.ts";
import ContentVisualIcon from "./icons/ContentVisualIcon.tsx";

export default function YourChoice() {
  const t = useT().yourChoice;
  const choices = [
    { icon: "people", ...t.cards.moderation },
    { icon: "feed", ...t.cards.algorithms },
    { icon: "profile", ...t.cards.portability },
  ] as const;
  return (
    <section class="section choices">
      <h2 class="text-section">{t.heading}</h2>
      <p class="text-body">{t.intro}</p>
      <div class="choice-list">
        {choices.map(({ title, body, icon }, index) => (
          <details key={title} open={index === 0}>
            <summary>
              <ContentVisualIcon name={icon} />
              <h3 class="text-subsection">{title}</h3>
            </summary>
            <p class="text-body">{body}</p>
          </details>
        ))}
      </div>
      <p class="text-body-sm">{t.footnote}</p>
    </section>
  );
}
