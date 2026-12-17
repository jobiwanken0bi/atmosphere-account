import AtmosphereHandle from "./AtmosphereHandle.tsx";
import { HostSymbol } from "./SignInHandoff.tsx";

/**
 * Edit and Done, like the top of an old iPhone list. It's a checkbox, so it
 * works before any script does and nothing reloads. See .edit-toggle in
 * screens.css for what it shows and hides.
 */
export function EditSavedAccounts({ editing = false }: { editing?: boolean }) {
  return (
    <label class="gel gel-slate gel-sm edit-toggle">
      <input
        type="checkbox"
        class="sr-only"
        checked={editing}
        autoComplete="off"
      />
      <span>
        Edit<span class="sr-only">saved accounts</span>
      </span>
      <span>Done</span>
    </label>
  );
}

export interface SavedAccountToRemove {
  did: string;
  handle: string;
  pictureUrl: string;
  /** Draws the host's symbol too, where the list beneath shows one. */
  host?: string;
  hostName?: string | null;
}

/** The list while it's being edited. */
export function RemoveSavedAccounts(
  { accounts, returnTo }: {
    accounts: SavedAccountToRemove[];
    /** Where to come back to, still editing. */
    returnTo: string;
  },
) {
  return (
    <div class="saved-editing">
      <ul class="list" aria-label="Remove Saved Accounts">
        {accounts.map((account) => (
          <li key={account.did}>
            <form method="post" action="/oauth/forget" class="cell">
              <input type="hidden" name="did" value={account.did} />
              <input type="hidden" name="next" value={returnTo} />
              <span
                class="signin-account-avatar"
                data-initial={account.handle.slice(0, 1)}
                aria-hidden="true"
              >
                <span class="signin-account-avatar-fallback">
                  {account.handle.slice(0, 1).toUpperCase()}
                </span>
                <img
                  src={account.pictureUrl}
                  alt=""
                  width="42"
                  height="42"
                  loading="lazy"
                  decoding="async"
                />
              </span>
              <span class="signin-account-copy">
                <strong>
                  <AtmosphereHandle handle={account.handle} wraps />
                </strong>
                <span data-account-host={account.host}>
                  {account.host && <HostSymbol />}
                  {account.hostName
                    ? `Hosted by ${account.hostName}`
                    : "Saved on this device"}
                </span>
              </span>
              <button
                type="submit"
                class="gel gel-silver gel-sm"
                aria-label={`Remove @${account.handle} from this browser`}
              >
                <span>Remove</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
      <p class="list-note">
        This only takes an account off this browser. It doesn’t close the
        account or log you out anywhere.
      </p>
    </div>
  );
}
