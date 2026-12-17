import { useT } from "../i18n/mod.ts";
import { Photo } from "./SocialMoments.tsx";

const WHEEL = "handle-wheel";

/**
 * An example only. The field opens a wheel, like the first iPhone's. The wheel
 * is a set of radio buttons in a popover, so it works without JavaScript.
 * static/handle-wheel.js lets you spin it.
 */
export default function HostHandleDemo() {
  const t = useT().providers.handleExplainer;
  const handles = t.examples.map(({ prefix, suffix }) => `@${prefix}${suffix}`);
  return (
    <div class="handle-picker">
      <button type="button" class="handle-field" popovertarget={WHEEL}>
        <Photo scene="portrait" />
        <span class="handle-prompt">{t.preview}</span>
        <span class="handle-value">
          {handles.map((handle) => <span key={handle}>{handle}</span>)}
        </span>
        <svg class="handle-cap" aria-hidden="true" viewBox="0 0 44 44">
          <path d="M14 17.5h16L22 28.5z" />
        </svg>
      </button>

      <div
        id={WHEEL}
        class="wheel"
        popover="auto"
        role="dialog"
        aria-labelledby="handle-wheel-title"
      >
        <div class="wheel-bar">
          <strong id="handle-wheel-title">{t.pickerTitle}</strong>
          <button
            type="button"
            class="gel gel-sm"
            popovertarget={WHEEL}
            popovertargetaction="hide"
          >
            {t.done}
          </button>
        </div>
        <div class="wheel-window">
          <div
            class="wheel-rows"
            role="radiogroup"
            aria-labelledby="handle-wheel-title"
          >
            {t.examples.map(({ label, suffix }, index) => (
              <label key={suffix}>
                <input
                  type="radio"
                  name="handle-example"
                  value={suffix}
                  checked={index === 0}
                  autocomplete="off"
                  aria-label={`${label}, ${handles[index]}`}
                />
                <i class="host-icon shine" aria-hidden="true" />
                <span>{handles[index]}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
