import { useT } from "../i18n/mod.ts";
import { Photo } from "./SocialMoments.tsx";

/** An example only. The browser manages the selection, even without JavaScript. */
export default function HostHandleDemo() {
  const { preview, examples } = useT().providers.handleExplainer;
  return (
    <label class="host-handle-demo">
      <Photo scene="portrait" />
      <span class="handle-prompt">{preview}</span>
      <select>
        {examples.map(({ label, prefix, suffix }) => (
          <option key={suffix} title={label} value={prefix + suffix}>
            @{prefix}
            {suffix}
          </option>
        ))}
      </select>
      <svg
        class="handle-toggle"
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="34"
        height="34"
        fill="none"
        stroke="currentColor"
        stroke-width="2.3"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m7 9 5-5 5 5m-10 6 5 5 5-5" />
      </svg>
    </label>
  );
}
