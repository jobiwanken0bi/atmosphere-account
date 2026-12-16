import { asset } from "fresh/runtime";
import { useT } from "../i18n/mod.ts";

function Troll() {
  return (
    <svg class="pixel-troll" viewBox="0 0 16 15" shape-rendering="crispEdges">
      <path
        fill="#401335"
        d="M0 0h2v1h1v1h2v1h6V2h2V1h1V0h2v6h-1v6h-2v2h-3v1H6v-1H3v-2H1V6H0Z"
      />
      <path
        fill="#ff377a"
        d="M1 1h1v1h1v1h2v1h6V3h2V2h1V1h1v4h-1v6h-2v2H4v-2H2V5H1Z"
      />
      <path fill="#ff94a8" d="M3 5h8v1H3Z" />
      <path fill="#fff" d="M3 7h3v1h1v2H3ZM13 7h-3v1H9v2h4Z" />
      <path
        fill="#401335"
        d="M3 6h2v1h2v2H5V8H3ZM13 6h-2v1H9v2h2V8h2ZM6 11h4v1H6Z"
      />
    </svg>
  );
}

function Note() {
  return (
    <svg class="pixel-note" viewBox="0 0 13 14" shape-rendering="crispEdges">
      <path
        fill="#391657"
        d="M3 2h4V1h4V0h2v11h-1v1H8v-1H7V8h1V7h2V5H8v1H6v7H5v1H1v-1H0v-3h1V9h2Z"
      />
      <path
        fill="#fd4c9e"
        d="M4 3h4V2h3V1h1v9h-1v1H8V9h1V8h2V4H7v1H5v7H4v1H1v-2h1v-1h2Z"
      />
      <path fill="white" d="M2 11h1v1H2ZM9 9h1v1H9Z" />
    </svg>
  );
}

function Wings() {
  return (
    <svg class="case-wings" viewBox="0 0 60 32" shape-rendering="crispEdges">
      {[false, true].map((right) => (
        <g
          key={String(right)}
          transform={right ? "translate(60) scale(-1 1)" : undefined}
        >
          <g>
            <path
              fill="#295090"
              d="M0 3h2v1h2v2h4v2h5v1h4v2h3v13h-7v-1h-3v-2H8v-2H6v-2H4v-3H2v-3H0Z"
            />
            <path
              fill="white"
              d="M1 5h1v1h2v1h3v2h5v1h4v2h3v10h-7v-2H9v-2H7v-2H5v-3H3v-3H1Z"
            />
            <path
              fill="#94c9ff"
              d="M2 10h2v1h3v1h4v1H6v-1H3v-1H2ZM5 15h3v1h4v1H7v-1H5ZM10 19h4v1h3v3h-4v-1h-2v-1h-1Z"
            />
          </g>
        </g>
      ))}
    </svg>
  );
}

export default function YourChoice() {
  const t = useT().yourChoice;
  const choices = [
    { ...t.cards.moderation, art: "shield-aero", accent: <Troll /> },
    { ...t.cards.algorithms, art: "mixer-aero", accent: <Note /> },
    { ...t.cards.portability, art: "feature-case", accent: <Wings /> },
  ];
  return (
    <section class="section choices" id="your-choice">
      <h2 class="text-section">{t.heading}</h2>
      <p class="text-body">{t.intro}</p>
      <div class="choice-list">
        {choices.map(({ title, body, art, accent }, index) => (
          <details key={title} open={index === 0}>
            <summary>
              <span class="choice-art" aria-hidden="true" data-sticker>
                {accent}
                <img
                  src={asset(`/assets/${art}.webp`)}
                  width={art === "feature-case" ? 432 : 192}
                  height={art === "feature-case" ? 288 : 192}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              </span>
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
