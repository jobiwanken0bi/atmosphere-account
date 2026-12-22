import { smallAvatarUrl } from "./media.ts";

/**
 * Bluesky's public CDN is the preferred display path for avatar-shaped
 * AT Protocol blobs. The user's PDS remains canonical; this only avoids
 * sending hot avatar/icon image traffic through our app server.
 *
 * Keep this behind a helper so we can swap the CDN/proxy strategy later if
 * the ecosystem standardizes a different blob CDN.
 */
export function bskyCdnAvatarUrl(did: string, cid: string): string {
  return `https://cdn.bsky.app/img/avatar/plain/${did}/${cid}`;
}

/** The picture saved with an account in this browser. Ones saved before we kept
 * it there still come from the people who have logged in here. */
export function savedAccountPicture(
  account: { did: string; avatarCid?: string | null },
): string {
  return account.avatarCid
    ? smallAvatarUrl(bskyCdnAvatarUrl(account.did, account.avatarCid))
    : `/api/registry/avatar/${encodeURIComponent(account.did)}`;
}
