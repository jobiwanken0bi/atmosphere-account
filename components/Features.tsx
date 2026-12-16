import { useT } from "../i18n/mod.ts";
import { Photo, Status } from "./SocialMoments.tsx";

export default function Features() {
  const { features: t, social } = useT();
  const examples = [
    {
      ...t.items.universalIdentity,
      visual: (
        <div class="mention">
          <Photo scene="cat" />
          <span class="chat">
            {social.mention} <b>{social.handle}</b>
          </span>
        </div>
      ),
    },
    {
      ...t.items.ownAccount,
      visual: (
        <div class="keepsakes">
          <Photo scene="dog" />
          <Photo scene="portrait" />
          <Photo scene="surf" />
        </div>
      ),
    },
    {
      ...t.items.anyoneBuilds,
      visual: (
        <div class="build-apps">
          {["bluesky.jpg", "leaflet.jpg", "tangled.jpg"].map((file) => (
            <img
              key={file}
              width="58"
              height="58"
              alt=""
              loading="lazy"
              src={`/atmosphere-app-icons/${file}`}
            />
          ))}
          <span>+</span>
        </div>
      ),
    },
    {
      ...t.items.personalSites,
      visual: (
        <div class="domain-example">
          <Status />
          <span class="pixel-art buddy-computer" data-sticker />
          <span class="chat from-you">{social.domain}</span>
        </div>
      ),
    },
  ];
  return (
    <section class="section feature-section">
      <h2 class="text-section">{t.heading}</h2>
      <div class="post-wall">
        {examples.map(({ title, description, visual }) => (
          <div key={title} class="feature-post">
            <div class="feature-visual" aria-hidden="true">{visual}</div>
            <h3 class="text-subsection">{title}</h3>
            <p class="text-body-sm">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
