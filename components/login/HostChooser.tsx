import type { CreateAccountHostOption } from "../../lib/create-account-hosts.ts";
import { siteOrigin } from "../../lib/env.ts";
import { appImageUrl, smallAvatarUrl } from "../../lib/media.ts";
import { AppHeader, knownAs, type LoginAppView } from "./AccountPicker.tsx";
import LoginPage, {
  Chevron,
  NO_SPELLCHECK,
  Picture,
  VERBATIM,
} from "./LoginPage.tsx";

/** Enough to choose from without a wall of names. */
const SHOWN = 6;

export interface HostChooserView {
  app: LoginAppView;
  /** The request to come back to with the new account. */
  path: string;
  cancelHref: string;
  hosts: (CreateAccountHostOption & { signupHref: string })[];
  /** Looks again, more forgivingly than this page can on its own. */
  searchPath: string;
  /** This page's own address. */
  retryHref: string;
  notice?: { message: string; bad?: boolean } | null;
  unavailable?: boolean;
}

/** Where a new account should live, for someone who came from an app. */
export default function HostChooser(view: HostChooserView) {
  const { app, path, hosts, notice } = view;
  const open = hosts.filter((host) => host.signupStatus === "open");
  const invited = hosts.filter((host) => host.signupStatus !== "open");
  return (
    <LoginPage title="Create an Account" cancelHref={view.cancelHref}>
      <AppHeader app={app} title="Create an Account">
        <p class="to">
          Choose a host to keep your account. You’ll sign up there, then come
          straight back to <b {...VERBATIM}>{knownAs(app)}</b>.
        </p>
      </AppHeader>
      {notice && (
        <p
          class={notice.bad ? "say bad" : "say"}
          role={notice.bad ? "alert" : "status"}
        >
          {notice.message}
        </p>
      )}
      {hosts.length === 0
        ? (
          <>
            <p class="say" role="status">
              {view.unavailable
                ? "The list of hosts couldn’t be loaded."
                : "No hosts are taking new accounts right now."}
            </p>
            <a class="main" href={view.retryHref}>Try Again</a>
          </>
        )
        : (
          <div data-hosts={view.searchPath}>
            {hosts.length > SHOWN && <Search />}
            <HostGroup hosts={open} />
            {invited.length > 0 && (
              <>
                {open.length > 0 && (
                  <h2 class="group" data-hosts-heading>Invite Only</h2>
                )}
                <HostGroup hosts={invited} />
              </>
            )}
            <p class="say" data-hosts-none role="status" hidden>
              No hosts match. Try another word.
            </p>
          </div>
        )}
      <p class="after">
        Have an account? <a href={`${path}&entry=manual`}>Log In</a>
      </p>
      <p class="fine">
        One account works in every Atmosphere app, and you can move it to
        another host later.
      </p>
    </LoginPage>
  );
}

/** Needs the script, so it's the script that shows it. */
function Search() {
  return (
    <div class="search" data-hosts-search hidden>
      <label class="sr" for="find-host">Search Hosts</label>
      <div class="field">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.5 15.5 5 5" />
        </svg>
        <input
          id="find-host"
          type="search"
          placeholder="Name, place or interest…"
          autocomplete="off"
          autocapitalize="none"
          {...NO_SPELLCHECK}
          enterkeyhint="search"
        />
      </div>
    </div>
  );
}

function HostGroup({ hosts }: { hosts: HostChooserView["hosts"] }) {
  if (hosts.length === 0) return null;
  const rest = hosts.slice(SHOWN);
  return (
    <ul class="list hosts" data-hosts-list>
      {hosts.slice(0, SHOWN).map((host) => (
        <HostRow key={host.host} host={host} />
      ))}
      {rest.length > 0 && (
        <li>
          <details>
            <summary class="row more">Show {rest.length} More</summary>
            <ul class="list">
              {rest.map((host) => <HostRow key={host.host} host={host} />)}
            </ul>
          </details>
        </li>
      )}
    </ul>
  );
}

function HostRow({ host }: { host: HostChooserView["hosts"][number] }) {
  const [picture, ...spares] = [host.avatarUrl, ...(host.spareAvatarUrls ?? [])]
    .flatMap((url) => {
      const image = appImageUrl(url, "icon");
      if (!image) return [];
      // These are on the site, and this page usually isn't.
      return [
        image.startsWith("/")
          ? new URL(image, siteOrigin()).href
          : smallAvatarUrl(image),
      ];
    });
  return (
    <li
      data-host-row={host.host}
      data-words={[host.name, host.host, host.description, host.location]
        .filter(Boolean).join(" ").toLowerCase()}
    >
      <a
        class="row"
        href={host.signupHref}
        rel="nofollow"
        data-busy={`Opening ${host.name}…`}
      >
        <Picture
          kind="logo"
          name={host.name}
          src={picture}
          spares={spares}
          size={40}
          lazy
        />
        <span class="who">
          <strong {...VERBATIM}>{host.name}</strong>
          <span data-busy-label>{host.description}</span>
          {host.recommendationLabel && (
            <span class="tag">{host.recommendationLabel}</span>
          )}
        </span>
        <Chevron />
        <span class="wait" aria-hidden="true" />
      </a>
    </li>
  );
}
