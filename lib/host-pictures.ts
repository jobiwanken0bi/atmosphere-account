import type { AccountHost } from "./account-hosts.ts";
import {
  hostApps,
  hostCatalogAvatar,
  hostCatalogEntry,
} from "./host-catalog.ts";
import { bundledHostMark } from "./host-marks.ts";

/**
 * A host's logo, then what to try if it won't load. What an operator chose
 * comes first. Until then our own copy of a logo is the surest to load, and a
 * host made for one app can borrow that app's icon.
 *
 * The account behind a home server is usually a person's, and its picture can
 * turn into a photo of them at any time. Until they claim the host, only the
 * picture we've looked at ourselves is used.
 */
export function hostPictures(
  host: Pick<AccountHost, "host" | "avatarUrl" | "verificationStatus">,
): string[] {
  const bundled = bundledHostMark(host.host);
  const apps = hostApps(host.host);
  const observed = host.verificationStatus === "observed";
  const personal = hostCatalogEntry(host.host)?.kind === "personal";
  const choices = [
    !(observed && (bundled || personal)) && host.avatarUrl,
    bundled && `/atmosphere-app-icons/${bundled}`,
    observed && !bundled && hostCatalogAvatar(host.host),
    apps.length === 1 && apps[0].iconUrl,
  ];
  return choices.filter((choice): choice is string => !!choice);
}
