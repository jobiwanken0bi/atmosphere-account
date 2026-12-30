import type { ComponentChildren } from "preact";
import type { buildAccountMenuProps } from "../lib/account-menu-props.ts";
import Footer from "./Footer.tsx";
import Nav from "./Nav.tsx";
import Sky from "./Sky.tsx";
import { WindowBack, WindowBar } from "./SkyFrame.tsx";

interface SkyScreenProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  active?: "hosts";
  /** The red button at the start of the bar. `text` is what fits on it. */
  back?: { href: string; text: string; label?: string };
  /** What sits at the end of the bar. */
  actions?: ComponentChildren;
  wide?: boolean;
  class?: string;
  /** One or more `screen-body`. The page's title goes in there, not the bar. */
  children: ComponentChildren;
}

/** A page that's one window under the homepage's sky: a host, Manage, claiming
 * a host, your app and the admin desk. */
export default function SkyScreen(
  { account, active, back, actions, wide = false, class: own, children }:
    SkyScreenProps,
) {
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} active={active} sky />
        <main class="page page-screen page-wallpaper" id="main-content">
          <Sky />
          <article
            class={["screen", wide && "screen-wide", "sky-window", own]
              .filter(Boolean).join(" ")}
          >
            <WindowBar
              navigation={back && (
                <WindowBack
                  href={back.href}
                  label={back.label ?? `Back to ${back.text}`}
                  text={back.text}
                />
              )}
            >
              {actions}
            </WindowBar>
            {children}
          </article>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}
