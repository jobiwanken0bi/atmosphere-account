/**
 * Who is logged in, where their account lives, and which accounts this browser
 * has saved for the Login screen.
 *
 * The avatar URL deliberately includes the DID as a query param —
 * `/api/me/avatar` resolves identity from the session cookie, so the
 * URL string would otherwise collide across accounts and the browser
 * would happily serve its `private, max-age=300` cache from the
 * previous user.
 */
import type { State } from "../utils.ts";
import { savedAccountPicture } from "./avatar.ts";
import {
  type HostVerificationStatus,
  knownAccountHostForPicker,
} from "./account-hosts.ts";

interface AccountMenuProps {
  user: { did: string; handle: string } | null;
  avatarUrl: string | null;
  accountHost: {
    host: string;
    displayName: string;
    endpoint: string;
    verificationStatus: HostVerificationStatus;
  } | null;
  rememberedAccounts: {
    did: string;
    handle: string;
    pictureUrl: string;
    accountHost?: ReturnType<typeof knownAccountHostForPicker>;
  }[];
}

export function buildAccountMenuProps(
  state: Pick<
    State,
    "user" | "accountHost" | "rememberedAccounts"
  >,
): AccountMenuProps {
  const user = state.user;
  return {
    user: user ? { did: user.did, handle: user.handle } : null,
    avatarUrl: user ? `/api/me/avatar?v=${encodeURIComponent(user.did)}` : null,
    accountHost: state.accountHost ?? null,
    rememberedAccounts: (state.rememberedAccounts ?? []).map((
      { did, handle, pdsUrl, avatarCid },
    ) => ({
      did,
      handle,
      pictureUrl: savedAccountPicture({ did, avatarCid }),
      accountHost: knownAccountHostForPicker(pdsUrl),
    })),
  };
}
