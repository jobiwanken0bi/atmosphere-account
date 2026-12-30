import { ATSTORE_URL } from "../lib/app-discovery.ts";
import {
  HOST_MANAGEMENT_CAPABILITIES,
  oauthSigninUrl,
} from "../lib/oauth-action.ts";
import { useT } from "../i18n/mod.ts";
import LocaleSwitcher from "./LocaleSwitcher.tsx";
import CloudMark from "./CloudMark.tsx";
import Switch from "./Switch.tsx";

/**
 * For people who run a host and need to get back in. It asks for everything
 * they'll need to edit it, and passes anyone still logged in straight through.
 */
const HOST_LOGIN_HREF = oauthSigninUrl({
  next: "/account",
  action: "host_manage",
  capabilities: HOST_MANAGEMENT_CAPABILITIES,
});

interface FooterProps {
  /**
   * Compact footer for the explore section: drops the wordmark, badges,
   * tagline and quote (those belong on the homepage) but keeps the logo,
   * link rail, locale switcher, host login and the way back up, so the page
   * still has a proper foot.
   */
  variant?: "default" | "compact";
}

export default function Footer({ variant = "default" }: FooterProps = {}) {
  const t = useT();
  const compact = variant === "compact";
  const logo = (
    <span class="footer-logo">
      <CloudMark alt={t.footer.logoAlt} />
    </span>
  );
  const links = (
    <nav class="footer-links" aria-label="Footer">
      <a href="https://atproto.com" target="_blank" rel="noopener noreferrer">
        {t.footer.links.atProtocol}
      </a>
      {!compact && <a href="/hosts">{t.footer.links.exploreHosts}</a>}
      {!compact && (
        <a href={ATSTORE_URL} rel="noreferrer">
          {t.footer.links.exploreApps}
        </a>
      )}
      <a href="/docs">{t.nav.docs}</a>
      <a href="/account/developer/apps">{t.footer.links.developers}</a>
      <a href="/terms">{t.footer.links.terms}</a>
      <a href="/privacy">{t.footer.links.privacy}</a>
    </nav>
  );
  const actions = (
    <div class="footer-actions">
      <a
        href={HOST_LOGIN_HREF}
        rel="nofollow"
        class="gel gel-silver gel-sm"
      >
        {t.footer.links.hostLogin}
      </a>
      <a href="#page-top" class="gel gel-silver gel-sm">
        {t.footer.backToTop}
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 20V4M5 11l7-7 7 7" />
        </svg>
      </a>
    </div>
  );

  if (compact) {
    return (
      <footer class="footer reveal">
        <div class="container text-center">
          {logo}
          {links}
          {actions}
          <LocaleSwitcher />
        </div>
      </footer>
    );
  }

  return (
    <footer class="footer home-footer reveal">
      {links}
      <div class="heart-word" aria-hidden="true" />
      <div class="web-stamps">
        <span
          class="blocked-stamp"
          role="img"
          aria-label={t.footer.blockedStamp}
          data-sticker
        />
        <span
          class="friends-stamp"
          role="img"
          aria-label={t.footer.stamp}
          data-sticker
        />
        <span
          class="open-web-stamp"
          role="img"
          aria-label={t.footer.openWebStamp}
          data-sticker
        />
      </div>
      <div class="footer-about">
        <p class="text-subsection">{t.footer.tagline}</p>
        <p class="footer-quote">{t.footer.quote()}</p>
      </div>
      <div class="footer-tools">
        <label class="still-switch">
          <input type="checkbox" />
          {t.footer.pauseGifs}
          <Switch />
        </label>
        <details class="art-credits">
          <summary>{t.footer.artCredits}</summary>
          <div class="art-sources">{t.footer.artSources()}</div>
        </details>
        {actions}
      </div>
      <LocaleSwitcher />
    </footer>
  );
}
