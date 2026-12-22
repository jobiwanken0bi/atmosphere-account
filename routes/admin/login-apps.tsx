import { define } from "../../utils.ts";
import Nav from "../../components/Nav.tsx";
import Footer from "../../components/Footer.tsx";
import { buildAccountMenuProps } from "../../lib/account-menu-props.ts";
import {
  buildLoginAppProductionChecks,
  countLoginAppsForTrustReview,
  listLoginAppsForTrustReview,
  type LoginApp,
  type LoginAppIdentityCheck,
  loginAppStatusLabel,
  LoginRequestError,
  moderateLoginAppTrustReview,
} from "../../lib/atmosphere-login.ts";
import { readAdminFormRequest } from "../../lib/admin-request.ts";

interface LoginAppReviewRow {
  app: LoginApp;
  checks: LoginAppIdentityCheck[];
}

interface PageProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  rows: LoginAppReviewRow[];
  pagination: LoginAppReviewPagination;
  message: string | null;
  error: string | null;
}

export interface LoginAppReviewPagination {
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
  offset: number;
  first: number;
  last: number;
}

export const LOGIN_APP_REVIEW_PAGE_SIZE = 20;
const LOGIN_APP_REVIEW_CHECK_CONCURRENCY = 4;

export const handler = define.handlers({
  async GET(ctx) {
    const requestedPage = parseLoginAppReviewPage(
      ctx.url.searchParams.get("page"),
    );
    let data: Awaited<ReturnType<typeof loadReviewPage>>;
    try {
      data = await loadReviewPage(requestedPage);
    } catch (error) {
      return appviewUnavailable(error);
    }
    return ctx.render(
      <LoginAppReviewPage
        account={buildAccountMenuProps(ctx.state)}
        rows={data.rows}
        pagination={data.pagination}
        message={messageFor(ctx.url.searchParams.get("saved"))}
        error={null}
      />,
    );
  },

  async POST(ctx) {
    const parsed = await readAdminFormRequest(ctx.req);
    if (!parsed.ok) return parsed.response;
    const form = parsed.value;
    const clientId = formText(form, "client_id");
    const expectedReviewRevision = formText(form, "review_revision");
    const action = formText(form, "action");
    const reason = formText(form, "reason");
    const requestedPage = parseLoginAppReviewPage(
      formText(form, "page") || ctx.url.searchParams.get("page"),
    );
    try {
      if (
        action !== "approve" && action !== "reject" && action !== "block"
      ) {
        throw new Error("Unknown review action.");
      }
      if (!ctx.state.user) throw new Error("Admin account missing.");
      await moderateLoginAppTrustReview({
        clientId,
        adminDid: ctx.state.user.did,
        action,
        reason,
        expectedReviewRevision,
      });
      return new Response(null, {
        status: 303,
        headers: {
          location: loginAppReviewSavedHref(requestedPage, action),
        },
      });
    } catch (err) {
      let data: Awaited<ReturnType<typeof loadReviewPage>>;
      try {
        data = await loadReviewPage(requestedPage);
      } catch (loadError) {
        return appviewUnavailable(loadError);
      }
      return ctx.render(
        <LoginAppReviewPage
          account={buildAccountMenuProps(ctx.state)}
          rows={data.rows}
          pagination={data.pagination}
          message={null}
          error={err instanceof Error ? err.message : String(err)}
        />,
        { status: err instanceof LoginRequestError ? err.status : 400 },
      );
    }
  },
});

export function LoginAppReviewPage(
  { account, rows, pagination, message, error }: PageProps,
) {
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main id="main-content" class="page page-screen">
          <div class="screen screen-wide">
            <div class="screen-bar">
              <a href="/admin" class="back">Admin</a>
              <h1>Login App Reviews</h1>
            </div>
            <div class="screen-body">
              {message && (
                <p role="status" class="notice notice-good">{message}</p>
              )}
              {error && <p role="alert" class="notice notice-bad">{error}</p>}
              <p class="list-note">
                Check who the app is, its return URLs and its notes before
                marking it Trusted. {reviewRangeLabel(pagination)}
              </p>
              <div class="list">
                <a class="cell cell-go" href="/admin/login-apps/all">
                  <span class="cell-main">
                    All Login Apps
                    <small>Find any app, and block or unblock it.</small>
                  </span>
                </a>
              </div>
              {rows.length === 0
                ? (
                  <div class="list acct-apart">
                    <p class="cell acct-empty">
                      {pagination.total === 0
                        ? "Nothing to review. Requests from developers show up here."
                        : "The list changed while this page loaded. Go to the previous page to carry on."}
                    </p>
                  </div>
                )
                : rows.map(({ app, checks }) => (
                  <ReviewCard
                    key={app.clientId}
                    app={app}
                    checks={checks}
                    page={pagination.page}
                  />
                ))}
              <LoginAppReviewPaginationNav pagination={pagination} />
            </div>
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

function ReviewCard(
  { app, checks, page }: {
    app: LoginApp;
    checks: LoginAppIdentityCheck[];
    page: number;
  },
) {
  return (
    <section>
      <h2 class="list-title">{app.appName}</h2>
      <form method="post">
        <input type="hidden" name="client_id" value={app.clientId} />
        <input type="hidden" name="page" value={String(page)} />
        <input
          type="hidden"
          name="review_revision"
          value={app.reviewRevision ?? ""}
        />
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
          {app.appUri && (
            <a
              class="cell cell-out"
              href={app.appUri}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span class="cell-main">
                Homepage
                <small>{app.appUri}</small>
                <span class="sr-only">(opens in a new tab)</span>
              </span>
            </a>
          )}
          {app.contactDid && (
            <div class="cell">
              <span class="cell-main">
                Owner
                <small class="acct-code">{app.contactDid}</small>
              </span>
            </div>
          )}
          <div class="cell">
            <span class="cell-main">
              Requested {formatWhen(app.reviewRequestedAt)}
              {app.reviewNotes && (
                <small class="acct-notes">{app.reviewNotes}</small>
              )}
            </span>
          </div>
          <details class="more acct-choice">
            <summary class="cell">
              <span class="cell-main">Return URLs</span>
              <span class="cell-value">{app.allowedReturnUris.length}</span>
            </summary>
            {app.allowedReturnUris.map((uri) => (
              <p class="cell acct-code" key={uri}>{uri}</p>
            ))}
          </details>
          <details class="more acct-choice">
            <summary class="cell">
              <span class="cell-main">Checks</span>
              <span class="cell-value">{checkSummary(checks)}</span>
            </summary>
            {checks.map((check) => (
              <div
                key={check.key}
                class="cell acct-check"
                data-status={check.status}
              >
                <span class="cell-main">
                  <span class="sr-only">
                    {check.status === "pass"
                      ? "Passed: "
                      : check.status === "warn"
                      ? "Worth a look: "
                      : "Failed: "}
                  </span>
                  {check.label}
                  <small>{check.body}</small>
                </span>
              </div>
            ))}
          </details>
          <label class="cell cell-stack">
            <span class="cell-main">Decision Note</span>
            <textarea
              name="reason"
              rows={3}
              placeholder="Optional. The developer sees this if you reject or block."
            />
          </label>
        </div>
        <div class="acct-decide">
          <button
            type="submit"
            name="action"
            value="approve"
            class="gel"
            disabled={!app.identityAvailable ||
              app.loginAvailability !== "available" ||
              !app.reviewRevision}
          >
            Trust
          </button>
          <button
            type="submit"
            name="action"
            value="reject"
            class="gel gel-silver"
          >
            Reject
          </button>
          <button type="submit" name="action" value="block" class="gel gel-red">
            Block
          </button>
        </div>
      </form>
    </section>
  );
}

function checkSummary(checks: LoginAppIdentityCheck[]): string {
  const open = checks.filter((check) => check.status !== "pass").length;
  return open === 0 ? "All passed" : `${open} to look at`;
}

async function loadReviewPage(requestedPage: number): Promise<{
  rows: LoginAppReviewRow[];
  pagination: LoginAppReviewPagination;
}> {
  const total = await countLoginAppsForTrustReview();
  const pagination = loginAppReviewPagination(requestedPage, total);
  const apps = await listLoginAppsForTrustReview({
    limit: pagination.pageSize,
    offset: pagination.offset,
  });
  const rows = await mapWithConcurrency(
    apps,
    LOGIN_APP_REVIEW_CHECK_CONCURRENCY,
    async (app) => ({
      app,
      checks: await buildLoginAppProductionChecks(app),
    }),
  );
  return { rows, pagination };
}

export function parseLoginAppReviewPage(
  value: string | null | undefined,
): number {
  const raw = value?.trim() ?? "";
  if (!/^[1-9]\d*$/.test(raw)) return 1;
  const page = Number(raw);
  return Number.isSafeInteger(page) ? page : 1;
}

export function loginAppReviewPagination(
  requestedPage: number,
  total: number,
  pageSize = LOGIN_APP_REVIEW_PAGE_SIZE,
): LoginAppReviewPagination {
  const safeTotal = Number.isFinite(total) ? Math.max(0, Math.trunc(total)) : 0;
  const requestedPageSize = Math.trunc(pageSize);
  const safePageSize = Number.isFinite(requestedPageSize) &&
      requestedPageSize > 0
    ? requestedPageSize
    : LOGIN_APP_REVIEW_PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(safeTotal / safePageSize));
  const safeRequestedPage = Number.isFinite(requestedPage)
    ? Math.max(1, Math.trunc(requestedPage))
    : 1;
  const page = Math.min(safeRequestedPage, pageCount);
  const offset = (page - 1) * safePageSize;
  return {
    page,
    pageSize: safePageSize,
    pageCount,
    total: safeTotal,
    offset,
    first: safeTotal === 0 ? 0 : offset + 1,
    last: Math.min(safeTotal, offset + safePageSize),
  };
}

export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  map: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const requestedConcurrency = Math.trunc(concurrency);
  const limit = Number.isFinite(requestedConcurrency) &&
      requestedConcurrency > 0
    ? Math.min(requestedConcurrency, items.length)
    : 1;
  const results = new Array<R>(items.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await map(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

export function LoginAppReviewPaginationNav(
  { pagination }: { pagination: LoginAppReviewPagination },
) {
  if (pagination.pageCount <= 1) return null;
  return (
    <nav class="pages" aria-label="App review pages">
      {pagination.page > 1
        ? (
          <a
            class="back"
            href={loginAppReviewPageHref(pagination.page - 1)}
            rel="prev"
          >
            Previous
          </a>
        )
        : <span />}
      <span>Page {pagination.page} of {pagination.pageCount}</span>
      {pagination.page < pagination.pageCount
        ? (
          <a
            class="back back-forward"
            href={loginAppReviewPageHref(pagination.page + 1)}
            rel="next"
          >
            Next
          </a>
        )
        : <span />}
    </nav>
  );
}

function loginAppReviewPageHref(page: number): string {
  return page > 1 ? `/admin/login-apps?page=${page}` : "/admin/login-apps";
}

function loginAppReviewSavedHref(page: number, action: string): string {
  const params = new URLSearchParams({ saved: action });
  if (page > 1) params.set("page", String(page));
  return `/admin/login-apps?${params.toString()}`;
}

function reviewRangeLabel(pagination: LoginAppReviewPagination): string {
  if (pagination.total === 0) return "No requests awaiting review.";
  return `Showing ${pagination.first}–${pagination.last} of ${pagination.total} requests.`;
}

function appviewUnavailable(error: unknown): Response {
  console.error("[admin] login app review queue unavailable:", error);
  return new Response("The app review queue is temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}

function formText(form: FormData | null, key: string): string {
  const value = form?.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function messageFor(value: string | null): string | null {
  if (value === "approve") return "App marked Trusted.";
  if (value === "reject") return "Review request rejected.";
  if (value === "block") return "App blocked.";
  return null;
}

function formatWhen(value: number | null): string {
  if (!value) return "recently";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}
