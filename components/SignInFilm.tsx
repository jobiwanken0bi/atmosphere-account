import { asset } from "fresh/runtime";
import { useT } from "../i18n/mod.ts";

const FILM_SECONDS = 36;
const FILM_TIME = `0:${FILM_SECONDS}`;

export default function SignInFilm() {
  const t = useT().providers.film;
  const cover = asset("/assets/sign-in-cover.webp");

  return (
    <div class="signin-film" id="how-sign-in-works">
      <link rel="stylesheet" href={asset("/assets/sign-in-film.css")} />
      <a
        class="film-preview"
        href={asset("/assets/sign-in.mp4")}
        aria-label={t.watch(FILM_SECONDS)}
        f-client-nav={false}
      >
        <span class="film-phone" aria-hidden="true">
          <img
            class="film-screen"
            src={cover}
            alt=""
            width={420}
            height={630}
            loading="lazy"
            decoding="async"
          />
          <span class="film-key" />
        </span>
        <span class="film-label" aria-hidden="true">
          {t.title}
          <span>{FILM_TIME}</span>
        </span>
      </a>

      <dialog class="film-theatre" aria-label={t.title}>
        <div class="film-phone">
          <button class="film-done" type="button">{t.done}</button>
          <button
            class="film-read"
            type="button"
            aria-label={t.transcript}
            aria-controls="film-words"
            aria-expanded="false"
          >
            {t.read}
          </button>
          <video
            class="film-screen"
            playsInline
            preload="none"
            aria-label={t.title}
            aria-describedby="film-words"
          />
          <div
            class="film-screen film-words"
            id="film-words"
            hidden
            tabIndex={0}
          >
            <p role="status" hidden>{t.unavailable}</p>
            <h3>{t.title}</h3>
            {t.steps.map((step) => <p key={step}>{step}</p>)}
          </div>
          <input
            class="film-seek"
            type="range"
            min="0"
            max={FILM_SECONDS}
            step="0.1"
            value="0"
            aria-label={t.seek}
          />
          <button
            type="button"
            class="film-sound"
            aria-label={t.mute}
            data-mute={t.mute}
            data-unmute={t.unmute}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22">
              <path fill="currentColor" d="M2 8h4l6-5v18l-6-5H2z" />
              <g
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                fill="none"
              >
                <path
                  class="audible"
                  d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"
                />
                <path class="silent" d="m16 9 6 6m-6 0 6-6" />
              </g>
            </svg>
          </button>
          <button
            class="film-key"
            type="button"
            aria-label={t.play}
            data-play={t.play}
            data-pause={t.pause}
            data-replay={t.replay}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24">
              <path class="play" fill="currentColor" d="M6 3l15 9-15 9z" />
              <path
                class="pause"
                fill="currentColor"
                d="M5 4h5v16H5zM14 4h5v16h-5z"
              />
              <path
                class="replay"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                fill="none"
                d="M4 10a8 8 0 1 0 2-4L3 9m0-6v6h6"
              />
            </svg>
          </button>
          <span class="film-time" aria-hidden="true">{FILM_TIME}</span>
        </div>
      </dialog>
      <script type="module" src={asset("/sign-in-film.js")} />
    </div>
  );
}
