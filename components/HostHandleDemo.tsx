import { useT } from "../i18n/mod.ts";
import { Photo } from "./SocialMoments.tsx";

/** An example only. The browser manages the selection, even without JavaScript. */
export default function HostHandleDemo() {
  const { preview, examples } = useT().providers.handleExplainer;
  return (
    <label class="host-handle-demo">
      <Photo scene="portrait" />
      <span>{preview}</span>
      <select>
        {examples.map(({ label, prefix, suffix }) => (
          <option key={suffix} title={label} value={prefix + suffix}>
            @{prefix}
            {suffix}
          </option>
        ))}
      </select>
    </label>
  );
}
