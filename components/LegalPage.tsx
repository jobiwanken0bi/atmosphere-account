import type { ComponentChildren } from "preact";
import { buildAccountMenuProps } from "../lib/account-menu-props.ts";
import Footer from "./Footer.tsx";
import Nav from "./Nav.tsx";

interface LegalPageProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  title: string;
  summary: string;
  children: ComponentChildren;
}

export default function LegalPage(
  { account, title, summary, children }: LegalPageProps,
) {
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main id="main-content" class="page page-screen">
          <article class="paper">
            <header class="paper-top">
              <h1>{title}</h1>
              <p>{summary}</p>
              <p class="paper-date">
                Effective <time dateTime="2026-08-12">August 12, 2026</time>
              </p>
            </header>
            {children}
          </article>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}
