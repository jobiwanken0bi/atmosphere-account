import { define } from "../utils.ts";
import Nav from "../components/Nav.tsx";
import Sky from "../components/Sky.tsx";
import Footer from "../components/Footer.tsx";
import { buildAccountMenuProps } from "../lib/account-menu-props.ts";

/** A person following a link gets a page. Everything else (an API, a missing
 * file, a script) keeps the short answer it can use. */
export function wantsNotFoundPage(req: Request): boolean {
  const { pathname } = new URL(req.url);
  return (req.method === "GET" || req.method === "HEAD") &&
    (req.headers.get("accept") ?? "").includes("text/html") &&
    !/^\/(api|assets|xrpc|oauth|\.well-known|_fresh)(\/|$)/.test(pathname) &&
    !/\.[a-z0-9]+$/i.test(pathname);
}

export const handler = define.handlers((ctx) => {
  const headers = { "cache-control": "no-store" };
  if (!wantsNotFoundPage(ctx.req)) {
    return new Response("Not Found", { status: 404, headers });
  }
  ctx.state.pageMeta = {
    preview: "not-found",
    title: "Cannot Open Page",
    description: "This page doesn’t exist.",
  };
  return ctx.render(
    <NotFoundPage account={buildAccountMenuProps(ctx.state)} />,
    { status: 404, headers },
  );
});

// The alert an iPhone used to show when a page wouldn't open.
function NotFoundPage(
  { account }: { account: ReturnType<typeof buildAccountMenuProps> },
) {
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} sky />
        <main id="main-content" class="page page-screen page-wallpaper lost">
          <Sky />
          <dialog class="alert" open aria-labelledby="lost-title">
            <h1 id="lost-title">Cannot Open Page</h1>
            <p>
              There’s nothing at this address. It may have moved, or the link
              may have a typo.
            </p>
            <div class="alert-actions">
              <a class="gel gel-slate" href="/hosts">Hosts</a>
              <a class="gel gel-slate" href="/">Home</a>
            </div>
          </dialog>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}
