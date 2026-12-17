import { useT } from "../i18n/mod.ts";

/** The sliding on and off switch. It's only a picture, so it goes inside the
 * label of the checkbox it belongs to, which sets `--open` to 1 when it's on. */
export default function Switch() {
  const t = useT().sharing.access;
  return (
    <span class="key-switch" aria-hidden="true">
      <span class="switch-strip">
        <span>{t.on}</span>
        <span>{t.off}</span>
      </span>
    </span>
  );
}
