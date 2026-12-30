import { IS_DEV } from "./env.ts";

/**
 * Starting a login or a sign-up contacts someone else's host, and can change
 * which account a browser is logged in to. So it has to be a person, on one of
 * our own pages. Anyone else gets our page, where they can press the button.
 */
const CRAWLER = /(?<!cu)bot|crawl|spider|slurp|externalagent|webindexer/i;
const SHOWN_COOKIE = IS_DEV ? "atmo_shown" : "__Host-atmo_shown";

/** POST isn't checked here. The CSRF check already covers it. */
export function startedHere(req: Request): boolean {
  if (req.method === "POST") return true;
  const agent = req.headers.get("user-agent") ?? "";
  if (!agent || CRAWLER.test(agent)) return false;
  const site = req.headers.get("sec-fetch-site");
  // Before the next line, so that developers can test their app's login.
  if (site === "same-origin") return true;
  if (/headless/i.test(agent)) return false;
  if (site) return site === "none" && hasSeenOurPage(req);
  // Every current browser says where a visit came from. One that doesn't is
  // either old, which is fine, or a crawler calling itself a current browser.
  if (!(req.headers.get("accept") ?? "").includes("text/html")) return false;
  const chromium = Number(/Chrom(?:e|ium)\/(\d+)/.exec(agent)?.[1] ?? 0);
  const firefox = Number(/Firefox\/(\d+)/.exec(agent)?.[1] ?? 0);
  return chromium < 80 && firefox < 90;
}

export function showOurPageFirst(req: Request, location: string): Response {
  const headers = new Headers({ location, "cache-control": "no-store" });
  // Browsers inside other apps can open every link as if it had been typed in.
  // Remember that this one has been to our page, so pressing again works.
  if (req.headers.get("sec-fetch-site") === "none") {
    headers.set(
      "set-cookie",
      `${SHOWN_COOKIE}=1; Path=/; Max-Age=600; HttpOnly; SameSite=Lax${
        IS_DEV ? "" : "; Secure"
      }`,
    );
  }
  return new Response(null, { status: 303, headers });
}

function hasSeenOurPage(req: Request): boolean {
  return (req.headers.get("cookie") ?? "").split(";").some((cookie) =>
    cookie.trim() === `${SHOWN_COOKIE}=1`
  );
}
