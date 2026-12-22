/** Every app registered for Login with Atmosphere, so an admin can find a bad
 * one and stop it straight away, or let it back in. */
import { define } from "../../../utils.ts";
import Nav from "../../../components/Nav.tsx";
import Footer from "../../../components/Footer.tsx";
import { buildAccountMenuProps } from "../../../lib/account-menu-props.ts";
import {
  type LoginApp,
  loginAppStatusLabel,
  LoginRequestError,
  moderateLoginAppTrustReview,
  searchLoginAppsForAdmin,
} from "../../../lib/atmosphere-login.ts";
import { readAdminFormRequest } from "../../../lib/admin-request.ts";
import {
  LOGIN_APP_REVIEW_PAGE_SIZE,
  type LoginAppReviewPagination,
  loginAppReviewPagination,
  parseLoginAppReviewPage,
} from "../login-apps.tsx";

const PATH = "/admin/login-apps/all";

export interface LoginAppsView {
  query: string;
  blockedOnly: boolean;
  page: number;
}

export function readLoginAppsView(
  read: (key: string) => string | null,
): LoginAppsView {
  return {
    query: (read("q") ?? "").trim().slice(0, 200),
    blockedOnly: read("show") === "blocked",
    page: parseLoginAppReviewPage(read("page")),
  };
}

export function loginAppsHref(view: LoginAppsView, saved?: string): string {
  const params = new URLSearchParams();
  if (view.query) params.set("q", view.query);
  if (view.blockedOnly) params.set("show", "blocked");
  if (view.page > 1) params.set("page", String(view.page));
  if (saved) params.set("saved", saved);
  return params.size ? `${PATH}?${params}` : PATH;
}

export const handler = define.handlers({
  async GET(ctx) {
    const params = ctx.url.searchParams;
    const view = readLoginAppsView((key) => params.get(key));
    const saved = params.get("saved");
    return await show(ctx, view, {
      message: saved === "block"
        ? "App blocked. It can’t start a login from now on."
        : saved === "unblock"
        ? "App unblocked. It’s back as an unverified app."
        : null,
    });
  },

  async POST(ctx) {
    const parsed = await readAdminFormRequest(ctx.req);
    if (!parsed.ok) return parsed.response;
    const text = (key: string) => {
      const value = parsed.value.get(key);
      return typeof value === "string" ? value : null;
    };
    const view = readLoginAppsView(text);
    const action = text("action");
    try {
      if (action !== "block" && action !== "unblock") {
        throw new LoginRequestError("Unknown action.");
      }
      if (!ctx.state.user) throw new LoginRequestError("Log in again.", 401);
      await moderateLoginAppTrustReview({
        clientId: text("client_id") ?? "",
        adminDid: ctx.state.user.did,
        action,
        reason: text("reason"),
      });
      return new Response(null, {
        status: 303,
        headers: { location: loginAppsHref(view, action) },
      });
    } catch (error) {
      if (!(error instanceof LoginRequestError)) return unavailable();
      return await show(ctx, view, { error: error.message }, error.status);
    }
  },
});

async function show(
  // deno-lint-ignore no-explicit-any
  ctx: any,
  view: LoginAppsView,
  notice: { message?: string | null; error?: string | null },
  status = 200,
): Promise<Response> {
  let found: Awaited<ReturnType<typeof searchLoginAppsForAdmin>>;
  let pagination: LoginAppReviewPagination;
  try {
    const search = (page: number) =>
      searchLoginAppsForAdmin({
        ...view,
        limit: LOGIN_APP_REVIEW_PAGE_SIZE,
        offset: (page - 1) * LOGIN_APP_REVIEW_PAGE_SIZE,
      });
    found = await search(view.page);
    pagination = loginAppReviewPagination(view.page, found.total);
    // The last page can empty out while somebody is on it.
    if (pagination.page !== view.page) found = await search(pagination.page);
  } catch {
    return unavailable();
  }
  return await ctx.render(
    <LoginAppsPage
      account={buildAccountMenuProps(ctx.state)}
      apps={found.apps}
      pagination={pagination}
      view={{ ...view, page: pagination.page }}
      {...notice}
    />,
    { status, headers: { "cache-control": "no-store" } },
  );
}

function unavailable(): Response {
  console.error("[admin] login app list unavailable");
  return new Response("The app list is temporarily unavailable.", {
    status: 503,
    headers: { "cache-control": "no-store" },
  });
}

export function LoginAppsPage(
  { account, apps, pagination, view, message, error }: {
    account: ReturnType<typeof buildAccountMenuProps>;
    apps: LoginApp[];
    pagination: LoginAppReviewPagination;
    view: LoginAppsView;
    message?: string | null;
    error?: string | null;
  },
) {
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main id="main-content" class="page page-screen">
          <div class="screen screen-wide">
            <div class="screen-bar">
              <a href="/admin/login-apps" class="back">Reviews</a>
              <h1>All Login Apps</h1>
            </div>
            <div class="screen-body">
              {message && (
                <p role="status" class="notice notice-good">{message}</p>
              )}
              {error && <p role="alert" class="notice notice-bad">{error}</p>}
              <form method="get" action={PATH} role="search" class="list">
                <label class="cell cell-stack">
                  <span class="cell-main">Find an App</span>
                  <input
                    type="search"
                    name="q"
                    value={view.query}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellcheck={false}
                    placeholder="Name, website, client ID or owner…"
                  />
                </label>
                <label class="cell">
                  <span class="cell-main">Blocked Apps Only</span>
                  <input
                    type="checkbox"
                    name="show"
                    value="blocked"
                    checked={view.blockedOnly}
                  />
                </label>
                <div class="cell">
                  <button type="submit" class="gel gel-block">Search</button>
                </div>
              </form>
              <p class="list-note" role="status">
                {pagination.total === 0
                  ? "No apps match."
                  : `Showing ${pagination.first}–${pagination.last} of ${pagination.total}.`}
              </p>
              {apps.map((app) => (
                <AppCard key={app.clientId} app={app} view={view} />
              ))}
              {pagination.pageCount > 1 && (
                <nav class="pages" aria-label="App pages">
                  {pagination.page > 1
                    ? (
                      <a
                        class="back"
                        rel="prev"
                        href={loginAppsHref({
                          ...view,
                          page: pagination.page - 1,
                        })}
                      >
                        Previous
                      </a>
                    )
                    : <span />}
                  <span>
                    Page {pagination.page} of {pagination.pageCount}
                  </span>
                  {pagination.page < pagination.pageCount
                    ? (
                      <a
                        class="back back-forward"
                        rel="next"
                        href={loginAppsHref({
                          ...view,
                          page: pagination.page + 1,
                        })}
                      >
                        Next
                      </a>
                    )
                    : <span />}
                </nav>
              )}
            </div>
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

function AppCard({ app, view }: { app: LoginApp; view: LoginAppsView }) {
  const blocked = app.status === "blocked";
  return (
    <section>
      <h2 class="list-title">{app.appName}</h2>
      <div class="list">
        <div class="cell">
          <span class="cell-main">
            Client ID
            <small class="acct-code">{app.clientId}</small>
          </span>
          <span class="cell-value light" data-status={app.status}>
            {loginAppStatusLabel(app.status)}
          </span>
        </div>
        {app.contactDid && (
          <div class="cell">
            <span class="cell-main">
              Owner
              <small class="acct-code">{app.contactDid}</small>
            </span>
          </div>
        )}
        {blocked && app.reviewDecisionReason && (
          <div class="cell">
            <span class="cell-main">
              Why It’s Blocked
              <small class="acct-notes">{app.reviewDecisionReason}</small>
            </span>
          </div>
        )}
        {/* Opening this first is the "are you sure?". */}
        <details class="more acct-choice">
          <summary class="cell">
            <span class="cell-main">
              {blocked ? "Unblock This App" : "Block This App"}
            </span>
          </summary>
          <form method="post" action={PATH} data-submit-once="true">
            <input type="hidden" name="client_id" value={app.clientId} />
            <input type="hidden" name="q" value={view.query} />
            <input
              type="hidden"
              name="show"
              value={view.blockedOnly ? "blocked" : ""}
            />
            <input type="hidden" name="page" value={String(view.page)} />
            {!blocked && (
              <label class="cell cell-stack">
                <span class="cell-main">Reason</span>
                <textarea
                  name="reason"
                  rows={3}
                  placeholder="Optional. The developer sees this…"
                />
              </label>
            )}
            <div class="cell">
              <button
                type="submit"
                name="action"
                value={blocked ? "unblock" : "block"}
                class={`gel gel-block ${blocked ? "" : "gel-red"}`}
                data-pending-label={blocked ? "Unblocking…" : "Blocking…"}
              >
                {blocked ? "Unblock" : "Block Now"}
              </button>
            </div>
          </form>
        </details>
      </div>
    </section>
  );
}
