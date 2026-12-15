import { useT } from "../i18n/mod.ts";
import { knownAccountHostForPicker } from "../lib/account-hosts.ts";
import { siteOrigin } from "../lib/env.ts";
import type { RememberedAccount } from "../lib/remembered-accounts.ts";
import AtmosphereHandle from "./AtmosphereHandle.tsx";
import BskyIcon from "./icons/BskyIcon.tsx";

// The login page must not ping a user's PDS or a host-supplied image URL
// just because the account is remembered. Reuse the site's own marks.
const hostMarks = new Map([
  ["blacksky.community", "blacksky.jpg"],
  ["northsky.social", "northsky.jpg"],
  ["sprk.so", "spark.png"],
  ["tangled.org", "tangled.jpg"],
  ["pckt.cafe", "pckt.jpg"],
  ["margin.cafe", "margin.jpg"],
]);

interface Props {
  account: RememberedAccount & { selectionPath?: string };
  appName: string;
}

export default function PickerAccountRow({ account, appName }: Props) {
  const host = knownAccountHostForPicker(account.pdsUrl);
  const mark = host && hostMarks.get(host.host);
  const hostedBy = useT().nav.account.hostedBy;
  return (
    <a
      href={account.selectionPath}
      class="login-picker-account-row"
      rel="nofollow"
    >
      <span class="login-picker-portrait" aria-hidden="true">
        <span class="login-picker-avatar">
          <span>{account.handle.slice(0, 1).toUpperCase()}</span>
          <img
            src={`/api/registry/avatar/${encodeURIComponent(account.did)}`}
            alt=""
            width="48"
            height="48"
            loading="lazy"
            decoding="async"
          />
        </span>
        {host && (
          <span
            class="login-picker-host-badge"
            title={hostedBy(host.displayName)}
          >
            {host.host === "bsky.network" ? <BskyIcon /> : (
              <>
                {host.displayName[0]}
                {mark && (
                  <span
                    class="login-picker-host-logo"
                    style={{
                      backgroundImage:
                        `url("${siteOrigin()}/atmosphere-app-icons/${mark}")`,
                    }}
                  />
                )}
              </>
            )}
          </span>
        )}
      </span>
      <span class="login-picker-account-copy">
        <strong>
          <AtmosphereHandle handle={account.handle} />
        </strong>
        {host
          ? (
            <span class="login-picker-host-name">
              {hostedBy(host.displayName)}
            </span>
          )
          : <span>Use this account with {appName}</span>}
      </span>
      <span class="login-picker-account-action">Continue</span>
    </a>
  );
}
