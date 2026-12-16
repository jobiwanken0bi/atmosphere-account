import { useT } from "../i18n/mod.ts";

export interface FilterLink {
  label: string;
  href: string;
}

export default function DirectoryFilters(
  { filters, resetHref }: { filters: FilterLink[]; resetHref: string },
) {
  const t = useT().hostsDirectory;
  if (!filters.length) return null;
  return (
    <nav class="directory-filters" aria-label={t.applied}>
      {filters.map(({ label, href }) => (
        <a
          key={href}
          href={href}
          aria-label={t.remove(label)}
        >
          <span>{label}</span>
          <span aria-hidden="true">×</span>
        </a>
      ))}
      <a class="directory-reset" href={resetHref}>
        {t.clearFilters}
      </a>
    </nav>
  );
}
