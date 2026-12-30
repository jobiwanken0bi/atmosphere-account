import type { ComponentChildren } from "preact";
import type { IslandMessages } from "../../i18n/messages/islands.ts";
import {
  hostDirectoryHref,
  type HostDirectoryView,
  HOSTS_PER_PAGE,
} from "../../lib/host-directory-navigation.ts";

/**
 * The filter, the count and the list on /hosts. The server draws them, and so
 * does the page as someone types.
 *
 * Call this instead of using it as a component. Fresh marks any link that a
 * component makes to the page it's on as current, and that's all of these.
 */
export function hostResults(
  { view, copy, total, page = 1, close = false, failed = false, rows }: {
    view: HostDirectoryView;
    copy: IslandMessages["hostsDirectory"];
    total: number;
    /** How many pages of the list are showing. */
    page?: number;
    /** Nothing matched, so these are only spelled like what was typed. */
    close?: boolean;
    /** The list didn't load. */
    failed?: boolean;
    rows?: ComponentChildren;
  },
) {
  const left = total - page * HOSTS_PER_PAGE;
  return (
    <>
      {view.signupStatus !== "all" && (
        <input
          type="hidden"
          name="signup"
          value={view.signupStatus}
          form="host-search"
        />
      )}
      {view.sort !== "recommended" && (
        <input type="hidden" name="sort" value={view.sort} form="host-search" />
      )}
      <nav class="segments host-scope" aria-label={copy.signupLabel}>
        {([
          ["all", copy.signupAll],
          ["open", copy.signupOpen],
          ["invite_required", copy.signupInvite],
        ] as const).map(([value, label]) => (
          <a
            key={value}
            href={hostDirectoryHref({ ...view, signupStatus: value })}
            aria-current={view.signupStatus === value ? "true" : undefined}
          >
            {label}
          </a>
        ))}
      </nav>

      {total > 0 && (
        <div class="host-count">
          <h2 class="list-title">
            {view.query
              ? (close ? copy.closeMatches : copy.matches)(total, view.query)
              : copy.count(total)}
          </h2>
          {view.query && (
            <a href={hostDirectoryHref({ ...view, query: "" })}>
              {copy.clearSearch}
            </a>
          )}
          {total > 1 && (
            <nav class="segments segments-sm" aria-label={copy.sortLabel}>
              {([
                [
                  "recommended",
                  view.query ? copy.sortBest : copy.sortRecommended,
                ],
                ["name", copy.sortName],
              ] as const).map(([value, label]) => (
                <a
                  key={value}
                  href={hostDirectoryHref({ ...view, sort: value })}
                  aria-current={view.sort === value ? "true" : undefined}
                >
                  {label}
                </a>
              ))}
            </nav>
          )}
        </div>
      )}

      {total > 0
        ? <ul class="host-list">{rows}</ul>
        : (
          <div class="empty" role={failed ? "alert" : undefined}>
            <p>
              {failed
                ? copy.loadError
                : view.query
                ? copy.noQueryMatch(view.query)
                : copy.noFilterMatch}
            </p>
            <a
              class="gel gel-silver"
              href={failed ? hostDirectoryHref(view, page) : "/hosts"}
            >
              {failed ? copy.retry : copy.showAll}
            </a>
          </div>
        )}
      {left > 0 && (
        <p class="host-more">
          <a
            href={`${hostDirectoryHref(view, page + 1)}#more`}
            rel="next"
            data-loading={copy.loadingMore}
          >
            {copy.showMore(Math.min(left, HOSTS_PER_PAGE))}
          </a>
          <span>{copy.showing(page * HOSTS_PER_PAGE, total)}</span>
        </p>
      )}
    </>
  );
}
