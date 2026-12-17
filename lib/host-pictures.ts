import type { AccountHost } from "./account-hosts.ts";
import { hostApps } from "./host-catalog.ts";
import { bundledHostMark } from "./host-marks.ts";

/**
 * A host's logo, then what to try if it won't load. What an operator chose
 * comes first. Until then our own copy of a logo is the surest to load, and a
 * host made for one app can borrow that app's icon.
 */
export function hostPictures(
  host: Pick<AccountHost, "host" | "avatarUrl" | "verificationStatus">,
): string[] {
  const bundled = bundledHostMark(host.host);
  const apps = hostApps(host.host);
  const choices = [
    host.avatarUrl,
    bundled && `/atmosphere-app-icons/${bundled}`,
    apps.length === 1 && apps[0].iconUrl,
  ];
  if (host.verificationStatus === "observed" && bundled) choices.shift();
  return choices.filter((choice): choice is string => !!choice);
}
