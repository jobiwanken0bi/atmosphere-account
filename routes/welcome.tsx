import { define } from "../utils.ts";
import Nav from "../components/Nav.tsx";
import Sky from "../components/Sky.tsx";
import Footer from "../components/Footer.tsx";
import AtmosphereHandle from "../components/AtmosphereHandle.tsx";
import { buildAccountMenuProps } from "../lib/account-menu-props.ts";
import { getHostDetailFromAppview } from "../lib/appview-client.ts";
import { accountHostKeyForEndpoint } from "../lib/account-hosts.ts";
import { ATSTORE_URL } from "../lib/app-discovery.ts";
import { hostAccountSettingsUrl } from "../lib/host-account-routing.ts";

/**
 * The end of creating an account. It reads the account this browser just saved,
 * so nobody has to be logged in here to see it, and it can be opened again by
 * anyone who forgot their new handle.
 */
export const handler = define.handlers({
  async GET(ctx) {
    const newest = ctx.state.rememberedAccounts[0];
    if (!newest) {
      return new Response(null, {
        status: 303,
        headers: { location: "/", "cache-control": "no-store" },
      });
    }
    const lives = accountHostKeyForEndpoint(newest.pdsUrl);
    const host = lives
      ? (await getHostDetailFromAppview(lives).catch(() => null))?.host ?? null
      : null;
    return ctx.render(
      <div id="page-top">
        <div class="content-layer">
          <Nav account={buildAccountMenuProps(ctx.state)} sky />
          <main id="main-content" class="page page-screen page-wallpaper">
            <Sky />
            <div class="screen">
              <div class="screen-bar">
                <h1>You’re All Set</h1>
              </div>
              <Welcome
                handle={newest.handle}
                hostName={host?.displayName ?? (lives || null)}
                settingsUrl={hostAccountSettingsUrl(host)}
              />
            </div>
          </main>
          <Footer variant="compact" />
        </div>
      </div>,
      { headers: { "cache-control": "no-store" } },
    );
  },
});

export function Welcome(
  { handle, hostName, settingsUrl }: {
    handle: string;
    hostName: string | null;
    settingsUrl: string | null;
  },
) {
  return (
    <div class="screen-body welcome">
      <p class="welcome-handle">
        <AtmosphereHandle handle={handle} wraps />
      </p>
      <p class="screen-intro">
        <span>This is your Atmosphere account.</span>{" "}
        <span>
          {hostName
            ? `${hostName} looks after it.`
            : "Your host looks after it."}
        </span>
      </p>
      <a class="gel gel-block" href={ATSTORE_URL} rel="noreferrer">
        Explore apps on ATStore <span aria-hidden="true">↗</span>
      </a>
      {settingsUrl && (
        <div class="list">
          <a class="cell cell-out" href={settingsUrl}>
            <span class="cell-main">
              Manage Your Account
              <small>Password, devices and app access, at {hostName}</small>
            </span>
          </a>
        </div>
      )}
      <p class="list-note">
        When an app says Login with Atmosphere, use this handle.
      </p>
    </div>
  );
}
