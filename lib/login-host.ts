/**
 * The host someone is about to log in at, for the login screens. Only a name
 * and logo we keep ourselves can stand in for a host's address, and only when
 * the page that asks for the password is really theirs. Nothing here fetches a
 * picture from a host, or from an address one supplied: each is a file of ours,
 * or the icon we list for the one app a host is for.
 */
import { knownAccountHostForPicker } from "./account-hosts.ts";
import { hostApps, hostCatalogEntry } from "./host-catalog.ts";
import { bundledHostMark } from "./host-marks.ts";
import type { AuthServerMetadata } from "./identity.ts";

export const HOST_MARK_PATH = "/atmosphere-app-icons/";
/** Drawn as an app elsewhere, so it isn't among the hosts' own marks. */
const BLUESKY = { host: "bsky.network", mark: "bluesky.jpg" };

export interface KnownHost {
  name: string;
  picture: string | null;
}

export interface LoginHost {
  /** Where the browser will really be. */
  address: string;
  /** Absent for a host we don't know, so its address has to do. */
  name?: string;
  picture?: string;
}

export function knownHost(url?: string | null): KnownHost | null {
  if (!url) return null;
  let address: URL;
  try {
    address = new URL(url);
  } catch {
    return null;
  }
  // Also turns away anything but a plain https address.
  const seeded = knownAccountHostForPicker(url);
  const listed = address.protocol === "https:" && !address.port &&
      !address.username && !address.password
    ? hostCatalogEntry(address.hostname)
    : null;
  const name = seeded?.displayName ?? listed?.name;
  if (!name) return null;
  const host = seeded?.host ?? address.hostname;
  const mark = host === BLUESKY.host ? BLUESKY.mark : bundledHostMark(host);
  const apps = hostApps(host);
  return {
    name,
    picture: mark
      ? `${HOST_MARK_PATH}${mark}`
      : apps.length === 1
      ? apps[0].iconUrl
      : null,
  };
}

/** An account's server can send its logins somewhere else, so go by that. */
export function loginHost(
  { issuer, authorization_endpoint }: Pick<
    AuthServerMetadata,
    "issuer" | "authorization_endpoint"
  >,
): LoginHost {
  const page = new URL(authorization_endpoint);
  const known = new URL(issuer).origin === page.origin
    ? knownHost(page.origin)
    : null;
  return {
    address: page.host,
    ...(known && { name: known.name }),
    ...(known?.picture && { picture: known.picture }),
  };
}
