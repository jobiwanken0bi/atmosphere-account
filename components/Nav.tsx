import { ATSTORE_URL } from "../lib/app-discovery.ts";
import { useT } from "../i18n/mod.ts";
import AccountMenu from "../islands/AccountMenu.tsx";
import CloudMark from "./CloudMark.tsx";

interface NavProps {
  home?: boolean;
  /**
   * Account state for the global account control. Anonymous callers render
   * only the public destinations; authenticated callers also get their menu.
   */
  account?: {
    user: { did: string; handle: string } | null;
    hasManagedAppProfile?: boolean;
    hasManagedHostProfiles?: boolean;
    hasManagedProfiles?: boolean;
    accountType?: "user" | "project" | null;
    avatarUrl?: string | null;
    publicProfileHandle?: string | null;
    accountHost?: {
      displayName: string;
      endpoint: string;
    } | null;
    /** Other accounts that have signed in on this device, used to
     *  power the in-menu account switcher. Optional — pages that
     *  don't have access to the per-request value (e.g. the static
     *  marketing nav) can omit it. */
    rememberedAccounts?: { did: string; handle: string }[];
  };
  disableScrollEffects?: boolean;
  active?: "hosts" | null;
}

export default function Nav(
  { account, home = false, disableScrollEffects = false, active = null }:
    NavProps = {},
) {
  const t = useT();
  const accountProps = account ?? {
    user: null,
    hasManagedAppProfile: false,
    hasManagedHostProfiles: false,
    hasManagedProfiles: false,
    accountType: null,
    avatarUrl: null,
    publicProfileHandle: null,
    accountHost: null,
    rememberedAccounts: [],
  };
  const rememberedAccounts = accountProps.rememberedAccounts ?? [];
  const hasAccountControl = Boolean(accountProps.user) ||
    rememberedAccounts.length > 0;
  const hostsCurrent = active === "hosts"
    ? { "aria-current": "page" as const, "data-current": "true" }
    : {};
  return (
    <nav
      class="nav"
      id="main-nav"
      data-scroll-effects={disableScrollEffects ? "false" : "true"}
    >
      <a class="nav-skip-link" href="#main-content">
        {t.nav.skip}
      </a>
      <a
        href={home ? "#page-top" : "/"}
        class="nav-logo"
        aria-label={t.nav.brand}
      >
        <span class="nav-symbol">
          <CloudMark />
        </span>
        <img
          class="nav-logo-text"
          src="/assets/wordmark.svg"
          width="117"
          height="20"
          alt=""
        />
      </a>
      <div class="nav-actions">
        <div class="nav-links">
          <a
            href="/hosts"
            class="nav-btn nav-btn-ghost"
            {...hostsCurrent}
          >
            {t.nav.hosts}
          </a>
          <a
            href={ATSTORE_URL}
            aria-label="Apps on ATStore"
            title="Apps on ATStore"
            rel="noreferrer"
            class="nav-btn nav-btn-ghost"
          >
            {t.nav.apps}
            <svg
              width="13"
              height="13"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.65"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3.5 12.5 12 4M4 4h8v8" />
            </svg>
          </a>
        </div>
        {
          /* Stable target for the staged no-store /api/account/nav-state
           * hydration contract. Keep server-rendering the authoritative menu
           * until all account-dependent directory CTAs share that boundary;
           * hydrating only the nav would make neither page variant identical. */
        }
        <div
          id="account-nav-slot"
          data-account-state-url="/api/account/nav-state"
        >
          {hasAccountControl && (
            <div class="nav-account">
              <AccountMenu
                user={accountProps.user}
                hasManagedProfiles={accountProps.hasManagedProfiles ?? false}
                accountType={accountProps.accountType ?? null}
                avatarUrl={accountProps.avatarUrl ?? null}
                publicProfileHandle={accountProps.publicProfileHandle ?? null}
                accountHost={accountProps.accountHost ?? null}
                rememberedAccounts={rememberedAccounts}
              />
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
