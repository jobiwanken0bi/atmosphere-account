/**
 * Admin: SVG-icon access request queue. Lists projects whose owner
 * has submitted a verification request, plus a roster of currently
 * granted projects with a Revoke action.
 */
import { define } from "../../utils.ts";
import Nav from "../../components/Nav.tsx";
import Footer from "../../components/Footer.tsx";
import AdminIconAccessGrant from "../../islands/AdminIconAccessGrant.tsx";
import AdminIconAccessRow from "../../islands/AdminIconAccessRow.tsx";
import AdminIconAccessRevoke from "../../islands/AdminIconAccessRevoke.tsx";
import AdminIconAccessVerifyButton from "../../islands/AdminIconAccessVerifyButton.tsx";
import { getMessages } from "../../i18n/mod.ts";
import type { Locale } from "../../i18n/mod.ts";
import {
  type GrantedIconAccessRow,
  type IconAccessLookupRow,
  type IconAccessRequestRow,
  listGrantedIconAccess,
  listPendingIconAccess,
  listUnverifiedIconAccess,
} from "../../lib/registry.ts";
import { buildAccountMenuProps } from "../../lib/account-menu-props.ts";

export const handler = define.handlers({
  async GET(ctx) {
    const [pending, unverified, granted] = await Promise.all([
      listPendingIconAccess().catch(() => [] as IconAccessRequestRow[]),
      listUnverifiedIconAccess().catch(() => [] as IconAccessLookupRow[]),
      listGrantedIconAccess().catch(() => [] as GrantedIconAccessRow[]),
    ]);
    return ctx.render(
      <Page
        account={buildAccountMenuProps(ctx.state)}
        pending={pending}
        unverified={unverified}
        granted={granted}
        locale={ctx.state.locale}
      />,
    );
  },
});

interface PageProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  pending: IconAccessRequestRow[];
  unverified: IconAccessLookupRow[];
  granted: GrantedIconAccessRow[];
  locale: Locale;
}

function Page({ account, pending, unverified, granted, locale }: PageProps) {
  const t = getMessages(locale).admin;
  const ti = t.iconAccess;
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main id="main-content" class="page page-screen">
          <div class="screen screen-wide">
            <div class="screen-bar">
              <a href="/admin" class="back">Admin</a>
              <h1>{ti.headline}</h1>
            </div>
            <div class="screen-body">
              <p class="list-note">{ti.subhead}</p>
              <h2 class="list-title">{ti.proactiveHeading}</h2>
              <AdminIconAccessGrant
                copy={{
                  inputLabel: ti.proactiveInputLabel,
                  placeholder: ti.proactivePlaceholder,
                  help: ti.proactiveHelp,
                  submit: ti.proactiveSubmit,
                  successSuffix: ti.proactiveSuccessSuffix,
                  notFound: ti.proactiveNotFound,
                  error: t.errorPrefix,
                }}
              />

              <h2 class="list-title">{ti.pendingHeading}</h2>
              {pending.length === 0
                ? (
                  <div class="list">
                    <p class="cell acct-empty">{ti.emptyPending}</p>
                  </div>
                )
                : (
                  <div class="list">
                    {pending.map((row) => (
                      <AdminIconAccessRow
                        key={row.did}
                        did={row.did}
                        handle={row.handle}
                        name={row.name}
                        email={row.email}
                        requestedAt={row.requestedAt}
                        copy={{
                          grant: ti.grant,
                          deny: ti.deny,
                          denyPrompt: ti.denyPrompt,
                          grantedLabel: ti.markedGranted,
                          deniedLabel: ti.markedDenied,
                          requestedAtLabel: ti.requestedAtLabel,
                          emailLabel: ti.emailLabel,
                          viewProfile: ti.viewProfile,
                          error: t.errorPrefix,
                        }}
                      />
                    ))}
                  </div>
                )}

              <h2 class="list-title">{ti.unverifiedHeading}</h2>
              {unverified.length === 0
                ? (
                  <div class="list">
                    <p class="cell acct-empty">{ti.emptyUnverified}</p>
                  </div>
                )
                : (
                  <div class="list">
                    {unverified.map((row) => (
                      <div class="cell acct-desk-row" key={row.did}>
                        <span class="cell-main">
                          {row.name}
                          <small>@{row.handle}</small>
                          <small class="acct-code">
                            {row.did}
                          </small>
                          <small>
                            {row.status === "denied"
                              ? ti.unverifiedDeniedStatus
                              : ti.unverifiedNeverRequestedStatus}
                          </small>
                        </span>
                        <AdminIconAccessVerifyButton
                          did={row.did}
                          label={ti.grant}
                          doneLabel={ti.markedGranted}
                          errorPrefix={t.errorPrefix}
                        />
                      </div>
                    ))}
                  </div>
                )}

              <h2 class="list-title">{ti.grantedHeading}</h2>
              {granted.length === 0
                ? (
                  <div class="list">
                    <p class="cell acct-empty">{ti.emptyGranted}</p>
                  </div>
                )
                : (
                  <div class="list">
                    {granted.map((row) => {
                      const reviewed = new Date(row.reviewedAt).toISOString()
                        .slice(0, 10);
                      return (
                        <div class="cell acct-desk-row" key={row.did}>
                          <span class="cell-main">
                            {row.name}
                            <small>@{row.handle}</small>
                            <small class="acct-code">
                              {row.did}
                            </small>
                            {row.email && (
                              <small>{ti.emailLabel}: {row.email}</small>
                            )}
                            <small>{ti.grantedAtLabel} {reviewed}</small>
                          </span>
                          <AdminIconAccessRevoke
                            did={row.did}
                            label={ti.revoke}
                            promptText={ti.denyPrompt}
                            doneLabel={ti.markedDenied}
                            errorPrefix={t.errorPrefix}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
            </div>
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}
