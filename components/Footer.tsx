import { ATSTORE_URL } from "../lib/app-discovery.ts";
import { useT } from "../i18n/mod.ts";
import LocaleSwitcher from "./LocaleSwitcher.tsx";
import CloudMark from "./CloudMark.tsx";

interface FooterProps {
  /**
   * Compact footer for the explore section: drops the marketing
   * tagline and the closing pull-quote (those belong on the homepage)
   * but keeps the logo, link rail, locale switcher, and back-to-top
   * affordance so the page still has a proper foot.
   */
  variant?: "default" | "compact";
}

export default function Footer({ variant = "default" }: FooterProps = {}) {
  const t = useT();
  const compact = variant === "compact";
  return (
    <footer class="footer reveal">
      <div class="container text-center">
        <span class="footer-logo">
          <CloudMark alt={t.footer.logoAlt} />
        </span>
        {!compact && <p class="text-subsection mb-3">{t.footer.tagline}</p>}
        <nav class="footer-links" aria-label="Footer">
          <a
            href="https://atproto.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.footer.links.atProtocol}
          </a>
          {!compact && <a href="/hosts">{t.footer.links.exploreHosts}</a>}
          {!compact && (
            <a href={ATSTORE_URL} rel="noreferrer">
              {t.footer.links.exploreApps}
            </a>
          )}
          <a href="/docs">{t.nav.docs}</a>
          <a href="/terms">{t.footer.links.terms}</a>
          <a href="/privacy">{t.footer.links.privacy}</a>
        </nav>
        {!compact && <p class="footer-quote">{t.footer.quote()}</p>}
        <a href="#page-top" class="back-to-top mt-4">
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
            <path d="M18 15l-6-6-6 6" />
          </svg>
          {t.footer.backToTop}
        </a>
        <LocaleSwitcher />
      </div>
      {!compact && (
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
      )}
      {!compact && (
        <details class="gif-credits">
          <summary>{t.footer.gifCredits}</summary>
          {t.footer.gifSources()}
        </details>
      )}
    </footer>
  );
}
