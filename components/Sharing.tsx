import { asset } from "fresh/runtime";
import { useT } from "../i18n/mod.ts";
import DemoApp from "./DemoApp.tsx";
import { Photo, type Snapshot } from "./SocialMoments.tsx";
import Switch from "./Switch.tsx";
import Trinket from "./Trinket.tsx";
import ContentVisualIcon from "./icons/ContentVisualIcon.tsx";

const audiences = ["public", "club", "self"] as const;

const faces = {
  club: ["dog", "cat", "flowers"],
  self: ["portrait"],
} as const;

const apps = [
  { name: "feed", label: "feed" },
  { name: "album", label: "photos" },
  { name: "journal", label: "journal" },
] as const;

// One app starts outside each Space, so there's something to let in.
const access = {
  club: { feed: true, album: true, journal: false },
  self: { feed: false, album: true, journal: true },
} as const;

// Where each of the club sits in the bubble, counting from the middle. The
// last one isn't in it.
const guests: [Snapshot | "anon", number | null][] = [
  ["dog", -1.5],
  ["cat", -0.5],
  ["portrait", 0.5],
  ["flowers", 1.5],
  ["anon", null],
];

/** Who that is, in pictures. The same faces turn up in the bubble. */
function Who({ audience }: { audience: typeof audiences[number] }) {
  return (
    <span class="who" aria-hidden="true">
      {audience === "public"
        ? (
          <img
            src={asset("/assets/earth.avif")}
            width="112"
            height="112"
            alt=""
            loading="lazy"
            decoding="async"
          />
        )
        : faces[audience].map((scene) => <Photo key={scene} scene={scene} />)}
    </span>
  );
}

/** One row of apps. Each Space remembers its own switches, so every app has a
 * checkbox per audience, stacked over the one picture. CSS uses whichever
 * belongs to the audience that's chosen, and the row itself never moves. */
function AppKeys() {
  const { social, sharing: t } = useT();
  return (
    <div class="app-keys" role="group" aria-label={t.access.question}>
      {apps.map(({ name, label }) => (
        <div key={name} class="app-key">
          {(["club", "self"] as const).map((audience) => (
            <input
              key={audience}
              type="checkbox"
              class={`key-${audience}`}
              id={`${audience}-${name}`}
              checked={access[audience][name]}
              aria-labelledby={`key-${name}`}
            />
          ))}
          {/* It's public, so this won't stay off. Purely a visual joke. */}
          <input
            type="checkbox"
            class="key-public"
            tabIndex={-1}
            aria-hidden="true"
          />
          <DemoApp name={label} />
          <span class="key-name">
            <span id={`key-${name}`}>{social[label]}</span>
            <span aria-hidden="true">{t.access.stuck}</span>
          </span>
          <Switch />
        </div>
      ))}
    </div>
  );
}

/** The Space, as a bubble. CSS moves everyone in and out to match the
 * controls, and pops it when the photo is for everyone. */
function Bubble() {
  const t = useT().sharing;
  return (
    <div class="space-preview" aria-hidden="true">
      <div class="space-scene">
        <div class="tiny-bubbles">
          <i />
          <i />
          <i />
        </div>
        <div class="orb">
          {/* The color in the skin swirls, behind what it reflects. */}
          <img
            class="orb-film"
            src={asset("/assets/bubble-film.avif")}
            width="720"
            height="720"
            alt=""
            loading="lazy"
            decoding="async"
          />
          <img
            class="orb-glass"
            src={asset("/assets/bubble-glass.avif")}
            width="720"
            height="720"
            alt=""
            loading="lazy"
            decoding="async"
          />
          {/* Decoded in step, so the bubble never blinks out before it pops. */}
          <span class="orb-burst">
            <img
              src={asset("/assets/bubble-pop.webp")}
              width="6240"
              height="520"
              alt=""
              loading="lazy"
              decoding="sync"
            />
          </span>
          <span class="bubble-thing">
            <span class="look look-print">
              <Photo scene="surf" />
            </span>
          </span>
        </div>
        {guests.map(([scene, seat]) => (
          <span
            key={scene}
            class={`guest ${scene} ${seat === null ? "" : "in-club"}`.trim()}
            style={{ "--club": seat ?? 0 }}
          >
            {scene === "anon"
              ? (
                <span class="snapshot">
                  <ContentVisualIcon name="profile" />
                </span>
              )
              : <Photo scene={scene} />}
          </span>
        ))}
        {/* What the near side reflects, in front of whoever is in there. */}
        <div class="orb orb-front">
          <img
            class="orb-shine"
            src={asset("/assets/bubble-shine.avif")}
            width="720"
            height="720"
            alt=""
            loading="lazy"
            decoding="async"
          />
        </div>
        {[...apps, { name: "nosy", label: "nosy" } as const].map((
          { name, label },
        ) => (
          <span key={name} class={`bubble-app ${name}`}>
            <DemoApp name={label} />
          </span>
        ))}
        <span class="side-note">{t.notInvited}</span>
        <span class="side-note either">{t.either}</span>
        <span class="side-note open">{t.open}</span>
      </div>
    </div>
  );
}

export default function Sharing() {
  const t = useT().sharing;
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
  return (
    <section class="section flow-section" id="sharing">
      {
        /* Friends out for a walk along the top of the card, like the pets that
          used to live on desktops. The one at the back wasn't invited. */
      }
      <div class="edge-walk" aria-hidden="true">
        <div class="walkers">
          <span class="pace">
            <Trinket name="walk-anon" />
          </span>
          <span class="pace">
            <Trinket name="walk-cat" />
          </span>
          <span class="pace">
            <Trinket name="walk-friend" />
          </span>
          <span class="pace">
            <Trinket name="walk-dog" />
          </span>
        </div>
      </div>
      <Trinket name="omg-no" />
      <div class="flow-story">
        <h2 class="text-section">{t.heading}</h2>
        <p class="text-body">{t.intro()}</p>
        <p class="text-body">{t.groupsIntro(groupsLink)}</p>
      </div>
      <Bubble />
      {
        /* Both choices are hypothetical. Nothing is sent to an app or changed
          on an account, and the whole example works before scripts load. */
      }
      <div class="flow-controls">
        <fieldset class="audience-preview">
          <legend>{t.question}</legend>
          <div class="share-box">
            <div class="share-bar">
              <div class="view-choices">
                {audiences.map((value) => (
                  <label key={value}>
                    <input
                      type="radio"
                      name="share-in"
                      id={`share-${value}`}
                      value={value}
                      checked={value === "club"}
                      aria-describedby={`${value}-note`}
                    />
                    <Who audience={value} />
                    {t[value]}
                  </label>
                ))}
              </div>
            </div>
            <AppKeys />
          </div>
          <div class="audience-notes text-body-sm">
            {audiences.map((value) => (
              <span key={value} id={`${value}-note`} data-for={value}>
                {t[`${value}Note`]}
              </span>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
}
