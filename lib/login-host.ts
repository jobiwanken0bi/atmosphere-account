/**
 * The host someone is about to log in at, for the login screens. Only a name
 * and logo we keep ourselves can stand in for a host's address, and only when
 * the page that asks for the password is really theirs. Nothing here fetches a
 * picture from a host, or from an address one supplied: each is a file of ours,
 * or the icon we list for the one app a host is for.
 */
import {
  accountHostKeyForEndpoint,
  knownAccountHostForPicker,
} from "./account-hosts.ts";
import { checkedAccountPage } from "./host-account-pages.ts";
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

export interface SavedHost extends KnownHost {
  /** Where to take access away from apps, once we've checked it's there. */
  accountPage: string | null;
}

export interface LoginHost {
  /** Where the browser will really be. */
  address: string;
  /** Absent for a host we don't know, so its address has to do. */
  name?: string;
  picture?: string;
}

/** An ordinary https address, with nothing in it to mislead anyone. */
function plainAddress(url?: string | null): URL | null {
  const address = url ? URL.parse(url) : null;
  return address?.protocol === "https:" && !address.port &&
      !address.username && !address.password
    ? address
    : null;
}

export function knownHost(url?: string | null): KnownHost | null {
  const address = plainAddress(url);
  if (!url || !address) return null;
  const seeded = knownAccountHostForPicker(url);
  const listed = hostCatalogEntry(address.hostname);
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

/** A saved account's host: its name and logo, or the address of one we don't
 * know. */
export function savedHost(url?: string | null): SavedHost | null {
  const address = plainAddress(url);
  return address && {
    ...(knownHost(url) ?? { name: address.hostname, picture: null }),
    accountPage: checkedAccountPage(accountHostKeyForEndpoint(url)),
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
