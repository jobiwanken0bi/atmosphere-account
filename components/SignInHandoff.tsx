import BskyIcon from "./icons/BskyIcon.tsx";

export interface HostHint {
  host: string;
  displayName: string;
}

// Both symbols are local. A remembered identity must never trigger a request
// for branding from a third party.
export function HostSymbol() {
  return (
    <span class="signin-host-symbol" aria-hidden="true">
      <svg
        class="signin-host-globe"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.65"
      >
        <circle cx="12" cy="12" r="9.5" />
        <ellipse cx="12" cy="12" rx="4.3" ry="9.5" />
        <path d="M2.5 12h19" />
      </svg>
      <BskyIcon class="signin-host-butterfly" />
    </span>
  );
}

export function SignInReturn({
  id,
  host,
  appName,
  approval = false,
}: {
  id?: string;
  host?: HostHint | null;
  appName?: string;
  approval?: boolean;
}) {
  return (
    <p class="signin-return" id={id} aria-live="polite" aria-atomic="true">
      <span>
        {approval ? "You’ll approve access with " : "You’ll sign in with "}
        <strong>
          <HostSymbol />
          <span data-host-name>{host?.displayName ?? "your account host"}</span>
        </strong>,
      </span>{" "}
      <span>
        {appName
          ? (
            <>
              then return to <bdi>{appName}</bdi>.
            </>
          )
          : "then return here automatically."}
      </span>
    </p>
  );
}

export function SignInOpening({ host }: { host?: HostHint | null }) {
  return (
    <span class="signin-opening" role="status" aria-atomic="true">
      <HostSymbol />
      <span data-opening-label>
        {host ? `Opening ${host.displayName}…` : "Opening sign-in…"}
      </span>
    </span>
  );
}
