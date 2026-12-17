import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import AtmosphereHandle from "../components/AtmosphereHandle.tsx";
import { useT } from "../i18n/mod.ts";

interface IconVariant {
  iconUrl: string;
  downloadFilename: string;
}

interface IconDownload {
  did: string;
  handle: string;
  name: string;
  color: IconVariant | null;
  bw: IconVariant | null;
  indexedAt: number;
}

type Tab = "color" | "bw";

export default function SvgIconDownloads() {
  const t = useT().developerResources.icons;
  const icons = useSignal<IconDownload[]>([]);
  const query = useSignal("");
  const tab = useSignal<Tab>("color");
  const loading = useSignal(true);
  const error = useSignal<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(globalThis.location?.search ?? "");
    const initialQuery = params.get("icon") ?? params.get("q");
    const initialVariant = params.get("variant");
    if (initialQuery) query.value = initialQuery.replace(/^@/, "");
    if (initialVariant === "bw" || initialVariant === "color") {
      tab.value = initialVariant;
    }

    let cancelled = false;
    async function loadIcons() {
      loading.value = true;
      error.value = null;
      try {
        const res = await fetch("/api/registry/icons", {
          headers: { accept: "application/json" },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json() as { icons?: IconDownload[] };
        if (!cancelled) {
          icons.value = Array.isArray(json.icons) ? json.icons : [];
        }
      } catch (err) {
        if (!cancelled) {
          error.value = err instanceof Error ? err.message : String(err);
        }
      } finally {
        if (!cancelled) loading.value = false;
      }
    }
    loadIcons();
    return () => {
      cancelled = true;
    };
  }, []);

  const needle = query.value.trim().toLowerCase();
  const matchesQuery = (icon: IconDownload) =>
    needle
      ? `${icon.name} ${icon.handle}`.toLowerCase().includes(needle)
      : true;

  const activeVariant = (icon: IconDownload): IconVariant | null =>
    tab.value === "bw" ? icon.bw : icon.color;

  // Only show projects that have published the currently-selected
  // variant. Switching tabs swaps the grid; the totals reflect the
  // chosen variant so the count never lies.
  const filtered = icons.value
    .filter(matchesQuery)
    .filter((icon) => activeVariant(icon) !== null);

  return (
    <div class="icon-downloads">
      <label class="search">
        <span class="sr-only">{t.searchLabel}</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="10" cy="10" r="6.75" />
          <path d="m15.2 15.2 5.3 5.3" />
        </svg>
        <input
          type="search"
          placeholder={t.searchPlaceholder}
          autocomplete="off"
          value={query.value}
          onInput={(event) => (query.value = event.currentTarget.value)}
        />
      </label>
      <div class="segments" role="radiogroup" aria-label={t.variantToggleLabel}>
        {([["color", t.variantColor], ["bw", t.variantBw]] as const).map((
          [value, label],
        ) => (
          <label key={value}>
            <input
              type="radio"
              class="sr-only"
              name="icon-variant"
              value={value}
              checked={tab.value === value}
              onChange={() => (tab.value = value)}
            />
            {label}
          </label>
        ))}
      </div>
      <p class="list-title" role="status">
        {loading.value
          ? t.loading
          : t.count.replace("{count}", String(filtered.length))}
      </p>
      {error.value && (
        <p class="notice notice-bad" role="alert">
          {t.error.replace("{error}", error.value)}
        </p>
      )}
      {!loading.value && !error.value && filtered.length === 0 && (
        <p class="list-note">
          {icons.value.length === 0
            ? t.empty
            : tab.value === "bw"
            ? t.emptyBw
            : t.noResults}
        </p>
      )}
      {filtered.length > 0 && (
        <ul class="list">
          {filtered.map((icon) => {
            const variant = activeVariant(icon)!;
            return (
              <li class="cell" key={`${icon.did}-${tab.value}`}>
                <span class="app-icon" style={{ "--s": "2.8rem" }}>
                  <img
                    src={variant.iconUrl}
                    alt={t.iconAlt.replace("{name}", icon.name)}
                    width="64"
                    height="64"
                    loading="lazy"
                  />
                </span>
                <span class="cell-main">
                  {icon.name}
                  <small>
                    <AtmosphereHandle handle={icon.handle} />
                  </small>
                </span>
                <a
                  href={variant.iconUrl}
                  download={variant.downloadFilename}
                  class="gel gel-silver gel-sm"
                >
                  {tab.value === "bw" ? t.downloadSvgBw : t.downloadSvg}
                </a>
              </li>
            );
          })}
        </ul>
      )}
      <a
        href="/api/registry/icons.zip"
        download="atmosphere-project-icons.zip"
        class="gel"
      >
        {t.downloadZip}
      </a>
    </div>
  );
}
