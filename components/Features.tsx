import type { JSX } from "preact";
import { asset } from "fresh/runtime";
import { useT } from "../i18n/mod.ts";
import { Friends, Photo } from "./SocialMoments.tsx";
import Trinket, { type TrinketName } from "./Trinket.tsx";
import ContentVisualIcon from "./icons/ContentVisualIcon.tsx";

function OneIdentity() {
  const { handle } = useT().social;
  return (
    <div class="identity-orbit">
      <div class="satellites" data-sticker="repeat">
        {["bluesky.jpg", "streamplace.svg", "leaflet.jpg", "tangled.jpg"].map((
          file,
        ) => (
          <span class="app-icon" key={file}>
            <img
              width="58"
              height="58"
              alt=""
              loading="lazy"
              decoding="async"
              src={`/atmosphere-app-icons/${file}`}
            />
          </span>
        ))}
      </div>
      <Photo scene="portrait" />
      <span class="feature-tag">
        <i class="presence" />
        {handle}
      </span>
    </div>
  );
}

function PortableAccount() {
  const { selfie } = useT().social;
  return (
    <div class="carry-on" data-sticker="repeat">
      <Photo scene="surf" />
      <span class="snapshot shot-selfie">
        <span>{selfie}</span>
      </span>
      <img
        src={asset("/assets/feature-case.avif")}
        width="432"
        height="288"
        alt=""
        loading="lazy"
        decoding="async"
      />
      <span class="case-tag">
        <Photo scene="portrait" />
      </span>
    </div>
  );
}

function NewApp() {
  const { familiarFaces } = useT().social;
  return (
    <div class="app-workbench" data-sticker="repeat">
      <div class="code-sample">
        <i class="window-lights" />
        <code>
          {"<MyApp>"}
          <span>{"<Friends />"}</span>
          {"</MyApp>"}
        </code>
      </div>
      <div class="app-design">
        <img
          src={asset("/assets/feature-star.avif")}
          width="256"
          height="256"
          alt=""
          loading="lazy"
          decoding="async"
        />
        <svg
          viewBox="0 0 18 23"
          fill="#0a0a1f"
          stroke="white"
          stroke-width="1.6"
        >
          <path d="M1 1.7V19l4.6-4.3L9 22l3.5-1.6L9 13h6.7Z" />
        </svg>
      </div>
      <span class="feature-tag">
        <Friends />
        {familiarFaces}
      </span>
    </div>
  );
}

function PersonalSite() {
  const { domain, welcome } = useT().social;
  return (
    <div class="personal-site">
      <div class="site-window">
        <span class="address-bar">
          <i class="window-lights" />
          <span>
            <ContentVisualIcon name="globe" />
            {domain}
          </span>
        </span>
        <span class="site-sky">{welcome}</span>
      </div>
      <span class="pixel-art buddy-computer" data-sticker="repeat" />
      <span class="feature-tag">
        <Photo scene="portrait" />
        @{domain}
      </span>
    </div>
  );
}

export default function Features() {
  const t = useT().features;
  const examples: {
    title: string;
    description: string;
    visual: JSX.Element;
    beside?: TrinketName;
  }[] = [
    { ...t.items.universalIdentity, visual: <OneIdentity /> },
    { ...t.items.ownAccount, visual: <PortableAccount /> },
    {
      ...t.items.anyoneBuilds,
      visual: <NewApp />,
      beside: "construction",
    },
    {
      ...t.items.personalSites,
      visual: <PersonalSite />,
      beside: "puppy",
    },
  ];
  return (
    <section class="section feature-section" id="built-different">
      <span class="text-face grin" aria-hidden="true">{"{ ^-^ }"}</span>
      <h2 class="text-section">{t.heading}</h2>
      <div class="post-wall">
        {examples.map(({ title, description, visual, beside }) => (
          <div key={title} class="feature-post">
            <div class="feature-visual" aria-hidden="true">{visual}</div>
            <h3 class="text-subsection">
              {title}
              {beside && <Trinket name={beside} />}
            </h3>
            <p class="text-body-sm">{description}</p>
          </div>
        ))}
        <Trinket name="anime-power" />
      </div>
    </section>
  );
}
