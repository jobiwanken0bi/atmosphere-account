/**
 * The English that islands use. Whatever is in here is downloaded with them, on
 * every page that has one, so it stays apart from the rest of the catalog in
 * `en.tsx`. That includes all of it, so components can keep using `useT()`.
 */
export const islands = {
  accountHostChooser: {
    reset: "Clear Search",
    empty: "No account hosts match those filters.",
    noOptions:
      "Direct signup is unavailable right now. Please try again shortly.",
    directCount: (count: number): string =>
      `${count.toLocaleString("en")} ${
        count === 1 ? "host" : "hosts"
      } with direct signup`,
    signupWith: (name: string): string => `Sign up with ${name}`,
    viewAll: "View All Hosts",
    query: "Search account hosts…",
    filter: "Filter by who can join",
    aboutHost: (name: string): string => `About ${name}`,
    close: "Close",
    fullProfile: "View Full Host Page",
    newTab: "(opens in a new tab)",
  },

  hostsDirectory: {
    retry: "Try Again",
    signupLabel: "Filter by who can join",
    signupAll: "All",
    signupOpen: "Open",
    signupInvite: "Invite Only",
    sortLabel: "Sort hosts",
    sortRecommended: "Popular",
    sortBest: "Best",
    sortName: "A–Z",
    count: (count: number): string =>
      `${count.toLocaleString("en")} ${count === 1 ? "host" : "hosts"}`,
    matches: (count: number, query: string): string =>
      `${count.toLocaleString("en")} ${
        count === 1 ? "host matches" : "hosts match"
      } “${query}”`,
    closeMatches: (count: number, query: string): string =>
      `${count.toLocaleString("en")} ${
        count === 1 ? "host" : "hosts"
      } close to “${query}”`,
    noQueryMatch: (query: string): string => `No hosts match “${query}”.`,
    noFilterMatch: "No hosts match that.",
    loadError: "The host list didn’t load. Try again in a moment.",
    clearSearch: "Clear Search",
    showAll: "Show All Hosts",
    showMore: (count: number): string => `Show ${count} More…`,
    showing: (shown: number, total: number): string =>
      `Showing ${shown.toLocaleString("en")} of ${total.toLocaleString("en")}`,
    loadingMore: "Loading…",
  },

  join: {
    lead: "Join",
    tail: "others and counting.",
    fallback: "Join the Atmosphere.",
    createAccount: "Create an account",
    countSource: "Account count from Jaz’s tracker (opens in a new tab)",
  },

  signin: {
    signInLabel: "Atmosphere Handle",
    handlePlaceholder: "yourhandle.com",
    previewLoading: "Looking up account…",
    previewNotFound: "No account found for that handle.",
  },

  switch: {
    on: "ON",
    off: "OFF",
  },

  icons: {
    heading: "Project SVG icons",
    intro:
      "Current verified project icons for developers building sign-in flows, app showcases, and directory experiences. This list follows profile updates automatically.",
    searchLabel: "Search icons",
    searchPlaceholder: "Search by project or handle",
    downloadZip: "Download all SVGs (ZIP)",
    downloadSvg: "Download SVG",
    downloadSvgBw: "Download B/W SVG",
    loading: "Loading current project icons…",
    count: "{count} SVG icons available",
    empty: "No verified project SVG icons are available yet.",
    emptyBw: "No verified projects have published a B/W icon yet.",
    noResults: "No icons match that search.",
    error: "Could not load icons: {error}",
    iconAlt: "{name} SVG icon",
    variantToggleLabel: "Icon variant",
    variantColor: "Color",
    variantBw: "B/W",
  },
} as const;
