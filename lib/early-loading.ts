/**
 * Browsers that know how can fetch a page as soon as you reach for its link,
 * so it's there when you press. These are the pages anyone can read, where
 * opening one changes nothing. Leave out anything that starts or finishes
 * something, or signs someone in.
 */
const READING = ["/", "/docs", "/docs/*", "/hosts", "/hosts/:host"];
const DOING = ["/hosts/claim", "/hosts/register", "/hosts/oauth-entry"];

/** Speculation rules, for a script tag. Browsers without them skip it. */
export const EARLY_LOADING = JSON.stringify({
  prefetch: [{
    where: {
      and: [
        { href_matches: READING },
        { not: { href_matches: DOING } },
        // islands/HostSearch.tsx fetches these itself.
        {
          not: { selector_matches: "#host-results a:not(.host-row a)" },
        },
      ],
    },
    // On hover, or as a press begins.
    eagerness: "moderate",
  }],
});
