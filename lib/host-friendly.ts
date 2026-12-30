import type { AccountHost, HostSignupStatus } from "./account-hosts.ts";

/** Sentences we once stored until we knew more. They describe our records, not
 * the host, so nobody should have to read them. */
export const PLACEHOLDER_HOST_DESCRIPTIONS = [
  "An account host observed in the public relay inventory.",
  "An account host observed from public account activity.",
];
const PLACEHOLDER_ENDING = /listed while .* details are confirmed\.$/;

export function isPlaceholderHostDescription(text: string): boolean {
  const written = text.trim();
  return !written || PLACEHOLDER_HOST_DESCRIPTIONS.includes(written) ||
    PLACEHOLDER_ENDING.test(written);
}

/** What stands in for a description where there has to be one. */
export const NO_HOST_DESCRIPTION = "This host hasn’t shared a description yet.";

/** One or two plain sentences: the operator's own words, or what we found. */
export function hostSummary(host: Pick<AccountHost, "description">): string {
  return isPlaceholderHostDescription(host.description)
    ? NO_HOST_DESCRIPTION
    : host.description.trim();
}

/** The canonical domain that identifies a host in the public directory. */
export function hostDirectoryDomain(
  host: Pick<AccountHost, "host">,
): string {
  return host.host.trim().toLowerCase();
}

/** The network endpoint hostname used by the host's PDS service. */
export function hostPdsDomain(
  host: Pick<AccountHost, "host" | "serviceEndpoint">,
): string {
  if (host.serviceEndpoint) {
    try {
      return new URL(host.serviceEndpoint).hostname.toLowerCase();
    } catch {
      // Fall through to the canonical inventory host.
    }
  }
  return host.host;
}

export function signupFriendlyLabel(status: HostSignupStatus): string {
  switch (status) {
    case "open":
      return "Open to everyone";
    case "invite_required":
      return "Invite only";
    case "closed":
      return "Closed for now";
    default:
      return "Not confirmed";
  }
}

export function signupFriendlyDetail(status: HostSignupStatus): string {
  switch (status) {
    case "open":
      return "You can create an account here.";
    case "invite_required":
      return "You’ll need an invite to create an account here.";
    case "closed":
      return "This host isn’t taking new accounts right now.";
    default:
      return "We haven’t confirmed how to join this host.";
  }
}
