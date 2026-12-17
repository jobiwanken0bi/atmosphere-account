import type { AccountHost } from "../../lib/account-hosts.ts";
import { hostCatalogEntry } from "../../lib/host-catalog.ts";
import { hostPictures } from "../../lib/host-pictures.ts";
import HostPicture from "./HostPicture.tsx";

export default function HostMark(
  { host, size, lazy }: { host: AccountHost; size?: string; lazy?: boolean },
) {
  return (
    <HostPicture
      host={host.host}
      kind={hostCatalogEntry(host.host)?.kind}
      pictures={hostPictures(host)}
      size={size}
      lazy={lazy}
    />
  );
}
