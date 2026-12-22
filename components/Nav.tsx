import { ATSTORE_URL } from "../lib/app-discovery.ts";
import { useT } from "../i18n/mod.ts";
import AtmosphereHandle from "./AtmosphereHandle.tsx";
import { NavMark, NavName } from "./NavBrand.tsx";

interface NavProps {
  home?: boolean;
  /** Who is logged in, if anyone. Nobody else sees a thing about accounts,
   * because there's nothing here they'd need to log in for. */
  account?: {
    user: { did: string; handle: string } | null;
    avatarUrl?: string | null;
  };
  /** The page opens on a photo of the sky, so the bar starts out clear. */
  sky?: boolean;
  disableScrollEffects?: boolean;
  active?: "hosts" | null;
}

/**
 * The bar is clear at the top of a page and solid once you scroll. When you come
 * back to a page partway down, this makes it solid from the first frame, before
 * static/nav-scroll.js is there to notice. It also has the whole page laid out
 * straight away, because your place on it depends on the height of everything
 * above. No double quotes or angle brackets, because they'd be escaped on the
 * way out.
 */
const KNOW_SCROLL = [
  "try{const page=document.documentElement.classList;",
  "if(location.hash)page.add('is-whole');",
  "const [n]=performance.getEntriesByType('navigation');",
  "const y=sessionStorage.getItem('scroll:'+location.pathname+location.search);",
  "if(/reload|back/.test(n?.type))if(Number(y)>40){page.add('is-whole');",
  "document.currentScript.parentElement.classList.add('scrolled')}}catch{}",
].join("");

export default function Nav(
  {
    account,
    home = false,
    sky = false,
    disableScrollEffects = false,
    active = null,
  }: NavProps = {},
) {
  const t = useT();
  const user = account?.user;
  const hostsCurrent = active === "hosts"
    ? { "aria-current": "page" as const, "data-current": "true" }
    : {};
  return (
    <nav
      class={home || sky ? "nav nav-sky" : "nav"}
      id="main-nav"
      data-scroll-effects={disableScrollEffects ? "false" : "true"}
    >
      <script>{KNOW_SCROLL}</script>
      <a class="nav-skip-link" href="#main-content">
        {t.nav.skip}
      </a>
      <a
        href={home ? "#page-top" : "/"}
        class="nav-logo"
        aria-label={t.nav.brand}
      >
        <span class="nav-symbol">
          <NavMark />
        </span>
        <NavName />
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
        {user && (
          <a
            href="/account"
            class="nav-me"
            aria-label={`Manage, logged in as @${user.handle}`}
          >
            <span
              class="nav-me-picture"
              data-initial={user.handle.slice(0, 1)}
              aria-hidden="true"
            >
              <b>{user.handle.slice(0, 1).toUpperCase()}</b>
              {account.avatarUrl && (
                <img
                  key={user.did}
                  src={account.avatarUrl}
                  alt=""
                  loading="eager"
                  decoding="async"
                  width={30}
                  height={30}
                />
              )}
            </span>
            <span class="nav-me-name">
              <AtmosphereHandle handle={user.handle} />
            </span>
          </a>
        )}
      </div>
    </nav>
  );
}
