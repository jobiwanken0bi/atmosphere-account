import {
  type AccountHost,
  getAccountHost,
  introducedHostRank,
  isAccountHostPubliclyListable,
  normalizeAccountHostPublicHttpsUrl,
} from "./account-hosts.ts";
import {
  accountCreationServiceEndpoint,
  currentHostOAuthCreationEvidence,
  type HostOAuthCreationEvidence,
  isAccountCreationDiscoveryCandidate,
  loadHostOAuthCreationEvidence,
} from "./host-oauth-creation.ts";
import {
  createAccountHostsFromAppview,
  getPublicHostDetail,
  listHostsFromAppview,
  previewSignupIndex,
} from "./appview-client.ts";
import { IS_LOCAL_DEV, IS_STAGING } from "./env.ts";
import {
  type LoginApp,
  resolveVerifiedPreferredAccountHost,
} from "./atmosphere-login.ts";
import { hostCatalogEntry, type HostKind } from "./host-catalog.ts";
import { hostSummary } from "./host-friendly.ts";
import { hostPictures } from "./host-pictures.ts";
import {
  accountHostSearchText,
  otherHandleEndings,
  searchHosts,
} from "./host-search.ts";
import { shortMemory } from "./short-memory.ts";

export const HOST_CAPABILITY_OAUTH_ACCOUNT_CREATION =
  "account.atmosphere.host.defs#capabilityOAuthAccountCreation";
const HOST_CAPABILITY_SUPPORTED =
  "account.atmosphere.host.defs#capabilitySupported";
const HOST_CAPABILITY_EXTERNAL =
  "account.atmosphere.host.defs#capabilityExternal";

export interface CreateAccountHostOption {
  name: string;
  host: string;
  href: string;
  /** What else handles there can end in, so people can search for one. */
  handleEndings?: string[];
  description: string;
  location: string | null;
  avatarUrl: string | null;
  /** More pictures to try if that one won't load. */
  spareAvatarUrls?: string[];
  /** What to draw when there's no picture at all. */
  kind?: HostKind;
  signupStatus: "open" | "invite_required";
  /** Signing up comes straight back here. Otherwise `href` is the host's page. */
  oauthAccountCreation: boolean;
  statusLabel: string;
  recommended: boolean;
  recommendationLabel: string | null;
}

interface ListCreateAccountHostOptions {
  query?: string;
  includeOpen?: boolean;
  includeInvite?: boolean;
  app?: LoginApp | null;
}

export async function listCreateAccountHostOptions(
  options: ListCreateAccountHostOptions = {},
): Promise<CreateAccountHostOption[]> {
  const remote = await createAccountHostsFromAppview({
    query: options.query,
    includeOpen: options.includeOpen,
    includeInvite: options.includeInvite,
    clientId: options.app?.clientId,
  });
  if (remote) {
    return remote.filter((host) => host.oauthAccountCreation === true);
  }
  const includeOpen = options.includeOpen !== false;
  const includeInvite = options.includeInvite !== false;
  const signupStatuses: ("open" | "invite_required")[] = [];
  if (includeOpen) signupStatuses.push("open");
  if (includeInvite) signupStatuses.push("invite_required");
  if (signupStatuses.length === 0) return [];

  const query = options.query?.trim() ?? "";
  const [listed, preferred] = await Promise.all([
    signupDirectory(""),
    options.app
      ? resolveVerifiedPreferredAccountHost(options.app).catch(() => null)
      : Promise.resolve(null),
  ]);

  const { hosts: source } = searchHosts(
    preferred ? [preferred, ...listed.hosts] : listed.hosts,
    query,
    accountHostSearchText,
  );
  // An app can prefer a host that isn't in the directory.
  const direct = preferred
    ? new Map([...listed.direct, ...await directSignupStatuses([preferred])])
    : listed.direct;
  const seen = new Set<string>();
  const choices = source.flatMap((host) => {
    const signupStatus = direct.get(host.host);
    const signupUrl = hostSignupPage(host) ??
      accountCreationServiceEndpoint(host);
    if (
      seen.has(host.host) || !signupUrl ||
      (signupStatus !== "open" && signupStatus !== "invite_required") ||
      !signupStatuses.includes(signupStatus)
    ) {
      return [];
    }
    seen.add(host.host);
    const recommended = preferred?.host === host.host;
    const [avatarUrl = null, ...spareAvatarUrls] = hostPictures(host);
    const handleEndings = otherHandleEndings(host);
    return [
      {
        name: host.displayName,
        host: host.host,
        href: signupUrl,
        ...(handleEndings.length ? { handleEndings } : {}),
        description: hostSummary(host),
        location: host.dataLocation ?? host.inferredLocation,
        avatarUrl,
        spareAvatarUrls,
        kind: hostCatalogEntry(host.host)?.kind,
        signupStatus,
        oauthAccountCreation: true,
        statusLabel: signupStatus === "open"
          ? "Open signup"
          : "Invite required",
        recommended,
        recommendationLabel: recommended && options.app
          ? `Recommended by ${options.app.appName}`
          : null,
      } satisfies CreateAccountHostOption,
    ];
  });
  // A search puts the best match first.
  return query ? choices : sortCreateAccountHostOptions(choices, source);
}

/** Direct signup, if available. Other hosts may still have a signup page. */
export async function createAccountOptionForHost(
  host: string,
): Promise<CreateAccountHostOption | null> {
  const options = await listCreateAccountHostOptions({ query: host });
  return options.find((option) => option.host === host) ?? null;
}

/**
 * The sign-up page on the host's own site. Operators choose theirs when they
 * claim a host. For the rest it's the one we found, never one that an
 * unclaimed host's record supplied.
 */
export function hostSignupPage(
  host: Pick<
    AccountHost,
    "host" | "signupStatus" | "signupUrl" | "source" | "verificationStatus"
  >,
): string | null {
  if (host.signupStatus === "closed") return null;
  return host.verificationStatus !== "observed" || host.source === "seeded"
    ? normalizeAccountHostPublicHttpsUrl(host.signupUrl)
    : hostCatalogEntry(host.host)?.signupUrl ?? null;
}

/** A host for anyone leads the list once this many people have an account
 * there. One that began last week can wait its turn. */
const ESTABLISHED_ACCOUNTS = 100;

/** Open signup first, then established hosts that are for anyone, then the
 * ones that say who they're for, then size. */
export function sortCreateAccountHostOptions(
  choices: CreateAccountHostOption[],
  hosts: AccountHost[],
): CreateAccountHostOption[] {
  const accountCounts = new Map(
    hosts.map((host) => [host.host, host.observedAccountCount]),
  );
  const ranks = new Map(
    hosts.map((host) => [host.host, introducedHostRank(host)]),
  );
  const accounts = ({ host }: CreateAccountHostOption) =>
    accountCounts.get(host) ?? 0;
  const isForAnyone = (choice: CreateAccountHostOption) =>
    choice.kind === "general" && accounts(choice) >= ESTABLISHED_ACCOUNTS;
  return [...choices].sort((a, b) =>
    Number(a.signupStatus === "invite_required") -
      Number(b.signupStatus === "invite_required") ||
    Number(isForAnyone(b)) - Number(isForAnyone(a)) ||
    (ranks.get(a.host) ?? 1) - (ranks.get(b.host) ?? 1) ||
    accounts(b) - accounts(a) ||
    a.host.localeCompare(b.host)
  );
}

/** The same for everyone, so one visit a minute reads it for all of them. */
const signupDirectory = shortMemory(async () => {
  const hosts = await loadDirectoryCandidates();
  return { hosts, direct: await directSignupStatuses(hosts) };
}, 60_000);

export async function loadDirectoryCandidates(
  load = listHostsFromAppview,
): Promise<AccountHost[]> {
  const hosts: AccountHost[] = [];
  for (let page = 1; page <= Math.ceil(1000 / 72); page++) {
    const result = await load({
      sort: "recommended",
      page,
      pageSize: 72,
    });
    hosts.push(...result.hosts);
    if (page * Math.max(1, result.pageSize) >= result.total) break;
  }
  return hosts.slice(0, 1000).filter((host) =>
    isAccountCreationDiscoveryCandidate(host)
  );
}

type SignupStatus = CreateAccountHostOption["signupStatus"];

/** Check the same way for a list, a search result and a single signup.
 * A local discovery result always wins, even if support was withdrawn. */
async function directSignupStatuses(
  hosts: AccountHost[],
): Promise<ReadonlyMap<string, SignupStatus>> {
  if (!hosts.length) return new Map();
  if (IS_STAGING) {
    return matchingPreviewSignups(hosts, await previewSignupIndex());
  }
  const evidence = await loadHostOAuthCreationEvidence(hosts);
  const missing = IS_LOCAL_DEV
    ? hosts.filter((h) => !evidence.has(h.host))
    : [];
  const direct = new Map<string, SignupStatus>();
  if (missing.length) {
    const index = await previewSignupIndex().catch((error) => {
      if (!evidence.size) throw error;
      return new Map<string, SignupStatus>();
    });
    for (const [name, status] of matchingPreviewSignups(missing, index)) {
      direct.set(name, status);
    }
  }
  const at = Date.now();
  for (const host of hosts) {
    const record = evidence.get(host.host);
    if (!isCreateAccountHostEligible(host, at, record)) continue;
    const status = host.signupStatus === "unknown"
      ? record?.signupStatus
      : host.signupStatus;
    if (status === "open" || status === "invite_required") {
      direct.set(host.host, status);
    }
  }
  return direct;
}

export function matchingPreviewSignups(
  hosts: AccountHost[],
  index: ReadonlyMap<string, SignupStatus>,
): ReadonlyMap<string, SignupStatus> {
  const matches = new Map<string, SignupStatus>();
  for (const host of hosts) {
    const status = index.get(host.host);
    if (!status || !isAccountCreationDiscoveryCandidate(host)) continue;
    if (host.signupStatus !== "unknown" && host.signupStatus !== status) {
      continue;
    }
    matches.set(host.host, status);
  }
  return matches;
}

/** Only the host's bound endpoint can start signup. startHostAccountCreation
 * then rechecks live provider support for prompt=create before redirecting. */
export async function directSignupEndpoint(
  hostName: string,
): Promise<string | null> {
  const host = IS_STAGING
    ? (await getPublicHostDetail(hostName)).host
    : await getAccountHost(hostName);
  if (!host || !isAccountCreationDiscoveryCandidate(host)) return null;
  const direct = await directSignupStatuses([host]);
  return direct.has(host.host) ? accountCreationServiceEndpoint(host) : null;
}

export function supportsOAuthAccountCreation(host: AccountHost): boolean {
  if (!host.serviceEndpoint || !host.capabilitiesJson) return false;
  try {
    const capabilities = JSON.parse(host.capabilitiesJson);
    if (!Array.isArray(capabilities)) return false;
    return capabilities.some((value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return false;
      }
      const capability = value as Record<string, unknown>;
      return capability.id === HOST_CAPABILITY_OAUTH_ACCOUNT_CREATION &&
        (capability.status === HOST_CAPABILITY_SUPPORTED ||
          capability.status === HOST_CAPABILITY_EXTERNAL);
    });
  } catch {
    return false;
  }
}

export function isCreateAccountHostEligible(
  host: AccountHost,
  at = Date.now(),
  evidence?: HostOAuthCreationEvidence,
): boolean {
  const detected = currentHostOAuthCreationEvidence(host, evidence, at);
  const signupStatus = host.signupStatus === "unknown"
    ? detected?.signupStatus
    : host.signupStatus;
  return detected !== null &&
    (signupStatus === "open" || signupStatus === "invite_required") &&
    isAccountHostPubliclyListable(host, at);
}
