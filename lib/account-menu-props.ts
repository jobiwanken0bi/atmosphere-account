/**
 * Tiny helper that assembles the props every signed-in `Nav account`
 * needs: the live user, a DID-versioned avatar URL (so the browser
 * doesn't reuse the previous account's portrait after switching),
 * the public profile handle for deep-linking, and the per-device
 * remembered-accounts list that powers the in-menu switcher.
 *
 * The avatar URL deliberately includes the DID as a query param —
 * `/api/me/avatar` resolves identity from the session cookie, so the
 * URL string would otherwise collide across accounts and the browser
 * would happily serve its `private, max-age=300` cache from the
 * previous user.
 */
import type { State } from "../utils.ts";
import type { AccountType } from "./account-types.ts";
import {
  type HostVerificationStatus,
  knownAccountHostForPicker,
} from "./account-hosts.ts";

interface AccountMenuProps {
  user: { did: string; handle: string } | null;
  hasManagedAppProfile: boolean;
  hasManagedHostProfiles: boolean;
  hasManagedProfiles: boolean;
  accountType: AccountType | null;
  avatarUrl: string | null;
  publicProfileHandle: string | null;
  accountHost: {
    host: string;
    displayName: string;
    endpoint: string;
    verificationStatus: HostVerificationStatus;
  } | null;
  rememberedAccounts: {
    did: string;
    handle: string;
    accountHost?: ReturnType<typeof knownAccountHostForPicker>;
  }[];
}

export function buildAccountMenuProps(
  state: Pick<
    State,
    "user" | "accountType" | "accountHost" | "rememberedAccounts"
  >,
  publicProfileHandle: string | null = null,
): AccountMenuProps {
  const user = state.user;
  const hasManagedAppProfile = user?.hasManagedAppProfile === true;
  const hasManagedHostProfiles = user?.hasManagedHostProfiles === true;
  return {
    user: user ? { did: user.did, handle: user.handle } : null,
    hasManagedAppProfile,
    hasManagedHostProfiles,
    hasManagedProfiles: user?.hasManagedProfiles === true ||
      hasManagedAppProfile || hasManagedHostProfiles,
    accountType: state.accountType ?? null,
    avatarUrl: user ? `/api/me/avatar?v=${encodeURIComponent(user.did)}` : null,
    publicProfileHandle,
    accountHost: state.accountHost ?? null,
    rememberedAccounts: (state.rememberedAccounts ?? []).map((
      { did, handle, pdsUrl },
    ) => ({
      did,
      handle,
      accountHost: knownAccountHostForPicker(pdsUrl),
    })),
  };
}
