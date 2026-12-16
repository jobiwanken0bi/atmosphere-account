import { asset } from "fresh/runtime";
import { ATSTORE_URL } from "../lib/app-discovery.ts";
import { useT } from "../i18n/mod.ts";

export const atmosphereApps = [
  { name: "Bluesky", file: "bluesky.jpg" },
  { name: "Spark", file: "spark.png" },
  { name: "Margin", file: "margin.jpg" },
  { name: "Mu Social", file: "mu-social.jpg" },
  { name: "Blacksky", file: "blacksky.jpg" },
  { name: "Stream Place", file: "stream-place.jpg" },
  { name: "Popfeed", file: "popfeed.jpg" },
  { name: "Offprint", file: "offprint.jpg" },
  { name: "Leaflet", file: "leaflet.jpg" },
  { name: "Germ", file: "germ.jpg" },
  { name: "Anisota", file: "anisota.jpg" },
  { name: "Tangled", file: "tangled.jpg" },
  { name: "Semble", file: "semble.jpg" },
  { name: "Beacon Bits", file: "beacon-bits.jpg" },
  { name: "Plyr", file: "plyr.jpg" },
  { name: "Pckt", file: "pckt.jpg" },
  { name: "Grain", file: "grain.svg" },
  { name: "Northsky", file: "northsky.jpg" },
  { name: "Cartridge", file: "cartridge.jpg" },
  { name: "Smoke Signal", file: "smoke-signal.jpg" },
  { name: "Blento", file: "blento.jpg" },
  { name: "Surf", file: "surf.jpg" },
  { name: "Sifa", file: "sifa.jpg" },
  { name: "Sill", file: "sill.jpg" },
];

export default function AppWave() {
  const t = useT();

  return (
    <div class="app-display">
      <div class="app-stage" data-field={asset("/assets/union-field.png")}>
        <div class="app-wave" role="img" aria-label={t.lottie.networkAlt}>
          {[0, 12].map((start) => (
            <div key={start} class="app-trail">
              {atmosphereApps.slice(start, start + 12).map((app) => (
                <span key={app.name} title={app.name}>
                  <img
                    src={`/atmosphere-app-icons/${app.file}`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    fetchPriority="low"
                    width={64}
                    height={64}
                  />
                </span>
              ))}
            </div>
          ))}
          <img
            class="app-center"
            src={asset("/assets/cloud-crystal.webp")}
            alt=""
            loading="lazy"
            width="480"
            height="480"
          />
        </div>
        <label class="app-pause" data-loop hidden>
          <input
            type="checkbox"
            class="sr-only"
            aria-label={t.lottie.pause}
          />
        </label>
      </div>
      <a
        href={ATSTORE_URL}
        rel="noreferrer"
        class="explore-cta-primary home-section-cta-button app-wave-cta"
      >
        {t.lottie.exploreApps}
        <svg
          class="home-explore-cta-arrow"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 19 19 5M6 5h13v13" />
        </svg>
      </a>
    </div>
  );
}
