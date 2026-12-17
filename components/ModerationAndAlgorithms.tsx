import { asset } from "fresh/runtime";
import { useT } from "../i18n/mod.ts";
import Cutscene from "./Cutscene.tsx";
import { Photo } from "./SocialMoments.tsx";
import Trinket from "./Trinket.tsx";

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

function AppSwitch() {
  return (
    <span class="app-switch">
      {["bluesky.jpg", "mu-social.jpg"].map((file) => (
        <span class="switch-tile shine" key={file}>
          <img
            src={`/atmosphere-app-icons/${file}`}
            width="128"
            height="128"
            alt=""
            loading="lazy"
            decoding="async"
          />
        </span>
      ))}
      <svg viewBox="0 0 16 16" shape-rendering="crispEdges">
        {[false, true].map((back) => (
          <g
            key={String(back)}
            transform={back ? "rotate(180 8 8)" : undefined}
          >
            <path
              fill="#75380c"
              d="M9 0h2v1h1v1h1v1h1v2h-1v1h-1v1h-1v1H9V6H1V2h8Z"
            />
            <path fill="#ffad08" d="M10 1h1v1h1v1h1v2h-1v1h-1v1h-1V5H2V3h8Z" />
            <path fill="#fff6a2" d="M2 3h9v1H2Z" />
          </g>
        ))}
      </svg>
      <span class="switch-profile">
        <Photo scene="portrait" />
        <i class="presence" />
      </span>
    </span>
  );
}

function ChoiceIcon({ name }: { name: "shield" | "mixer" }) {
  return (
    <img
      src={asset(`/assets/${name}-aero.avif`)}
      width="192"
      height="192"
      alt=""
      loading="lazy"
      decoding="async"
    />
  );
}

export default function YourChoice() {
  const t = useT().yourChoice;
  const choices = [
    {
      ...t.cards.moderation,
      art: (
        <>
          <Troll />
          <ChoiceIcon name="shield" />
        </>
      ),
    },
    {
      ...t.cards.algorithms,
      art: (
        <>
          <Note />
          <ChoiceIcon name="mixer" />
        </>
      ),
    },
    { ...t.cards.portability, art: <AppSwitch /> },
  ];
  return (
    <section class="section choices" id="your-choice">
      <h2 class="text-section">{t.heading}</h2>
      <p class="text-body">
        {t.intro}
        <span class="text-face shrug" aria-hidden="true">¯\_(ツ)_/¯</span>
      </p>
      <div class="choice-stack">
        <div class="choice-list">
          {choices.map(({ title, body, art }) => (
            <div key={title} class="choice-card">
              <span class="choice-art" aria-hidden="true" data-sticker="repeat">
                {art}
              </span>
              <h3 class="text-subsection">{title}</h3>
              <p class="text-body">{body}</p>
            </div>
          ))}
        </div>
        <Cutscene />
        <Trinket name="crowd" />
        <Trinket name="gamepad" />
      </div>
      <p class="text-body-sm">{t.footnote}</p>
    </section>
  );
}
