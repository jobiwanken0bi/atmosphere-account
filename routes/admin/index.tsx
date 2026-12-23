/**
 * Admin overview page. Aggregates moderation/curation queues so the
 * homepage shows what needs attention without per-section visits.
 */
import SkyScreen from "../../components/SkyScreen.tsx";
import { define } from "../../utils.ts";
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
    <SkyScreen account={account} back={{ href: "/account", text: "Manage" }}>
      <div class="screen-body">
        <h1>{t.overview.headline}</h1>
        <div class="list">
          <AdminLink
            href="/admin/icon-access"
            title={t.overview.iconAccessTitle}
            body={t.overview.iconAccessBody}
            waiting={iconAccessRequests}
          />
          <AdminLink
            href="/admin/login-apps"
            title="Login app reviews"
            body="Check who is behind an app before it’s marked Trusted."
            waiting={loginAppReviews}
          />
          <a class="cell cell-go" href="/admin/takedowns">
            <span class="cell-main">
              {t.overview.takedownsTitle}
              <small>{t.overview.takedownsBody}</small>
            </span>
            <span class="cell-value">{takenDown}</span>
          </a>
        </div>
        <p class="list-note">{t.overview.subhead}</p>
      </div>
    </SkyScreen>
  );
}

/** A red number means someone is waiting. */
function AdminLink(
  { href, title, body, waiting }: {
    href: string;
    title: string;
    body: string;
    waiting: number;
  },
) {
  return (
    <a class="cell cell-go" href={href}>
      <span class="cell-main">
        {title}
        <small>{body}</small>
      </span>
      {waiting > 0
        ? <span class="badge">{waiting}</span>
        : <span class="cell-value">0</span>}
    </a>
  );
}
