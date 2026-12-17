/**
 * Admin: list of currently taken-down profiles, with per-row Restore.
 * Server-renders one row per taken-down profile and mounts an island
 * so each can be restored inline without a full reload.
 */
import { define } from "../../utils.ts";
import Nav from "../../components/Nav.tsx";
import Footer from "../../components/Footer.tsx";
import AdminTakedownRow from "../../islands/AdminTakedownRow.tsx";
import { getMessages } from "../../i18n/mod.ts";
import type { Locale } from "../../i18n/mod.ts";
import {
  listTakenDownProfiles,
  type TakenDownProfileRow,
} from "../../lib/registry.ts";
import { buildAccountMenuProps } from "../../lib/account-menu-props.ts";

export const handler = define.handlers({
  async GET(ctx) {
    const rows = await listTakenDownProfiles().catch(
      () => [] as TakenDownProfileRow[],
    );
    return ctx.render(
      <AdminTakedownsPage
        account={buildAccountMenuProps(ctx.state)}
        rows={rows}
        locale={ctx.state.locale}
      />,
    );
  },
});

interface PageProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  rows: TakenDownProfileRow[];
  locale: Locale;
}

function AdminTakedownsPage({ account, rows, locale }: PageProps) {
  const t = getMessages(locale).admin;
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main id="main-content" class="page page-screen">
          <div class="screen screen-wide">
            <div class="screen-bar">
              <a href="/admin" class="back">Admin</a>
              <h1>{t.takedowns.headline}</h1>
            </div>
            <div class="screen-body">
              {rows.length === 0
                ? (
                  <div class="list">
                    <p class="cell acct-empty">{t.takedowns.empty}</p>
                  </div>
                )
                : (
                  <div class="list">
                    {rows.map((r) => (
                      <AdminTakedownRow
                        key={r.did}
                        did={r.did}
                        handle={r.handle}
                        name={r.name}
                        reason={r.takedownReason}
                        by={r.takedownBy}
                        at={r.takedownAt}
                        copy={{
                          reasonLabel: t.takedowns.reasonLabel,
                          byLabel: t.takedowns.byLabel,
                          atLabel: t.takedowns.atLabel,
                          restore: t.takedowns.restore,
                          confirmRestore: t.takedowns.confirmRestore,
                          restored: t.takedowns.restored,
                          error: t.errorPrefix,
                        }}
                      />
                    ))}
                  </div>
                )}
              <p class="list-note">{t.takedowns.subhead}</p>
            </div>
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}
