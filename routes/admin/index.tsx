/**
 * Admin overview page. Aggregates moderation/curation queues so the
 * homepage shows what needs attention without per-section visits.
 */
import { define } from "../../utils.ts";
import Nav from "../../components/Nav.tsx";
import Footer from "../../components/Footer.tsx";
import { getMessages } from "../../i18n/mod.ts";
import type { Locale } from "../../i18n/mod.ts";
import {
  countPendingIconAccess,
  countTakenDownProfiles,
} from "../../lib/registry.ts";
import { buildAccountMenuProps } from "../../lib/account-menu-props.ts";
import { countLoginAppsForTrustReview } from "../../lib/atmosphere-login.ts";

export const handler = define.handlers({
  async GET(ctx) {
    const [iconAccessRequests, takenDown] = await Promise.all([
      countPendingIconAccess().catch(() => 0),
      countTakenDownProfiles().catch(() => 0),
    ]);
    const loginAppReviews = await countLoginAppsForTrustReview().catch(() => 0);
    return ctx.render(
      <AdminHome
        account={buildAccountMenuProps(ctx.state)}
        iconAccessRequests={iconAccessRequests}
        takenDown={takenDown}
        loginAppReviews={loginAppReviews}
        locale={ctx.state.locale}
      />,
    );
  },
});

interface AdminHomeProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  iconAccessRequests: number;
  takenDown: number;
  loginAppReviews: number;
  locale: Locale;
}

function AdminHome(
  {
    account,
    iconAccessRequests,
    takenDown,
    loginAppReviews,
    locale,
  }: AdminHomeProps,
) {
  const t = getMessages(locale).admin;
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main id="main-content" class="admin-section">
          <div class="container" style={{ maxWidth: "920px" }}>
            <header class="admin-header">
              <h1 class="text-section">{t.overview.headline}</h1>
              <p class="text-body mt-2">{t.overview.subhead}</p>
            </header>

            <div class="admin-grid">
              <a href="/admin/icon-access" class="admin-card">
                <p class="admin-card-count">{iconAccessRequests}</p>
                <h2 class="admin-card-title">{t.overview.iconAccessTitle}</h2>
                <p class="admin-card-body">{t.overview.iconAccessBody}</p>
              </a>
              <a href="/admin/login-apps" class="admin-card">
                <p class="admin-card-count">{loginAppReviews}</p>
                <h2 class="admin-card-title">Login app trust</h2>
                <p class="admin-card-body">
                  Review Login with Atmosphere app identity, domains, logos, and
                  return URI allow-lists.
                </p>
              </a>
              <a href="/admin/takedowns" class="admin-card">
                <p class="admin-card-count">{takenDown}</p>
                <h2 class="admin-card-title">{t.overview.takedownsTitle}</h2>
                <p class="admin-card-body">{t.overview.takedownsBody}</p>
              </a>
            </div>
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}
