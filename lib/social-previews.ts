// The same list drives the image build and the page head. Explicit line breaks
// are for the artwork only. No query, profile or client data goes into a file name.
export const previewTitles = {
  home: "The last social\naccount you’ll\never need.",
  hosts: "Where your\naccount lives.",
  create: "Create an\naccount",
  signin: "Sign in",
  login: "Login with\nAtmosphere",
  welcome: "You’re all set!",
  account: "Manage your\naccount",
  developer: "Your apps",
  "app-settings": "App settings",
  "claim-host": "Claim your\nhost",
  "verify-host": "Verify your\nhost",
  "register-host": "Register\na host",
  "manage-host": "Manage\nyour host",
  "host-scenarios": "Host claim\nscenarios",
  "login-demo": "Try the\nlogin demo",
  "login-callback": "Login\ncallback",
  privacy: "Privacy policy",
  terms: "Terms of\nservice",
  admin: "Admin",
  "admin-icons": "Icon access",
  "admin-login": "Login app\nreviews",
  "admin-takedowns": "Takedowns",
  "not-found": "Page not\nfound",
  docs: "Developer\ndocs",
};

export type PreviewId = keyof typeof previewTitles;

const pages = new Map<string, PreviewId>([
  ["/", "home"],
  ["/hosts", "hosts"],
  ["/hosts/claim", "claim-host"],
  ["/hosts/register", "register-host"],
  ["/dev/host-claim", "host-scenarios"],
  ["/signin", "signin"],
  ["/login/select", "login"],
  ["/welcome", "welcome"],
  ["/account", "account"],
  ["/account/developer/apps", "developer"],
  ["/examples/atmosphere-login/app", "login-demo"],
  ["/examples/atmosphere-login/callback", "login-callback"],
  ["/privacy", "privacy"],
  ["/terms", "terms"],
  ["/admin", "admin"],
  ["/admin/icon-access", "admin-icons"],
  ["/admin/login-apps", "admin-login"],
  ["/admin/takedowns", "admin-takedowns"],
  ["/docs", "docs"],
  ["/developer-resources", "docs"],
]);

export function previewId(url: URL): PreviewId {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path === "/signin" && url.searchParams.get("mode") === "create") {
    return "create";
  }
  if (path.startsWith("/docs/")) return "docs";
  if (/^\/hosts\/[^/]+\/claim$/.test(path)) return "verify-host";
  if (/^\/hosts\/[^/]+\/manage$/.test(path)) return "manage-host";
  if (path.startsWith("/account/developer/apps/")) return "app-settings";
  // Host pages with a public profile supply their own image in pageMeta.
  return pages.get(path) ?? (path.startsWith("/hosts/") ? "hosts" : "home");
}

// Keep established public links for the three original cards.
const pngPaths: Partial<Record<PreviewId, string>> = {
  home: "/og-hero.png",
  hosts: "/og-hosts.png",
  docs: "/og-developer.png",
};

export function staticPreview(id: PreviewId) {
  const label = previewTitles[id].replaceAll("\n", " ");
  return {
    path: pngPaths[id] ?? `/og/${id}.jpg`,
    type: pngPaths[id] ? "image/png" : "image/jpeg",
    label,
    alt: `Atmosphere — ${label}`,
  };
}
