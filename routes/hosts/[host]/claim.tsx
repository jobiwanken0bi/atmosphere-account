import type { ComponentChildren } from "preact";
import { define } from "../../../utils.ts";
import { breakAtDots } from "../../../components/break-at-dots.tsx";
import Nav from "../../../components/Nav.tsx";
import Footer from "../../../components/Footer.tsx";
import Switch from "../../../components/Switch.tsx";
import HostMark from "../../../components/hosts/HostMark.tsx";
import CopyTextButton from "../../../islands/CopyTextButton.tsx";
import { buildAccountMenuProps } from "../../../lib/account-menu-props.ts";
import { proxyAppviewPageResponse } from "../../../lib/appview-client.ts";
import {
  type AccountHost,
  type AccountHostClaim,
  type AccountHostClaimAuthority,
  type AccountHostClaimRecovery,
  type AccountHostClaimResult,
  claimAccountHost,
  claimAccountHostWithAtprotoIdentity,
  claimAccountHostWithContactEmailEvidence,
  claimAccountHostWithDns,
  finalizeAccountHostEmailClaimRecovery,
  getAccountHost,
  getAccountHostClaim,
  getPendingAccountHostClaimRecovery,
  recordAccountHostClaimRecoveryNotification,
  reserveAccountHostClaimRecoveryNotification,
  resolveAccountHostClaimAuthority,
  verifiedAccountHostOwnerDid,
} from "../../../lib/account-hosts.ts";
import {
  type HostClaimProofMethod,
  hostSelfServiceClaimPolicy,
  verifyAtprotoHostClaimDomainProof,
  verifyHostClaimDomainProof,
} from "../../../lib/host-claim-proof.ts";
import {
  getHostContactEmailAvailability,
  hostContactEmailVerificationFailureMessage,
  type HostContactEmailVerificationFailureReason,
  inspectHostContactEmailChallenge,
  isHostContactEmailVerificationFailureReason,
  notifyHostContactEmailOfDnsRecovery,
  prepareHostContactEmailChallenge,
  requestHostContactEmailChallenge,
} from "../../../lib/host-claim-email.ts";
import {
  hostDnsChallengeVerificationFailureMessage,
  type HostDnsChallengeVerificationFailureReason,
  type InspectedHostDnsChallengeResult,
  inspectHostDnsChallenge,
  isHostDnsChallengeVerificationFailureReason,
  requestHostDnsChallenge,
} from "../../../lib/host-claim-dns.ts";
import {
  type ResolvedHostOwnerTransferContext,
  resolveHostOwnerTransferIntent,
} from "../../../lib/host-owner-transfer-intent.ts";
import { enforceDurableRateLimit } from "../../../lib/rate-limit.ts";
import {
  HOST_MANAGEMENT_CAPABILITIES,
  oauthSigninUrl,
} from "../../../lib/oauth-action.ts";
import { getSessionForCapabilities } from "../../../lib/oauth.ts";
import { oauthAddAccountHref } from "../oauth-entry.ts";
import {
  readFormDataRequestWithLimit,
  RequestBodyTooLargeError,
} from "../../../lib/security.ts";
import {
  rejectLegacyHostClaimAction,
  stripLegacyHostClaimToken,
} from "../../../lib/host-claim-legacy.ts";
import { IS_DEV } from "../../../lib/env.ts";
import { trustedRequestOrigin } from "../../../lib/atmosphere-origins.ts";
import { devHostClaimEmailOptions } from "../../../lib/dev-host-claim-email.ts";

export {
  rejectLegacyHostClaimAction,
  stripLegacyHostClaimToken,
} from "../../../lib/host-claim-legacy.ts";

const MAX_HOST_CLAIM_BODY_BYTES = 32_768;
const HOST_CLAIM_EMAIL_TOKEN_COOKIE = "atmo_host_claim_email_token";
const HOST_CLAIM_EMAIL_TOKEN_MAX_AGE_SECONDS = 20 * 60;
const HOST_CLAIM_EMAIL_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

type ClaimState =
  | "ready"
  | "claimed-by-you"
  | "claimed-by-other"
  | "not-authorized"
  | "verification"
  | "dns"
  | "email-token"
  | "email-sent"
  | "recovery-pending"
  | "recovery-ready"
  | "not-claimable"
  | "error";

type HostContactMethodState =
  | {
    status: "available";
    maskedEmail: string;
    deliveryConfigured: boolean;
  }
  | { status: "unavailable" }
  | { status: "lookup-error" }
  | { status: "retry" }
  | { status: "not-offered" };

type HostClaimDnsPurpose = "recover" | "strengthen" | null;

interface HostEmailSentState {
  maskedEmail: string;
  expiresAt: number;
  previewUrl: string | null;
}

interface HostClaimRecoveryView {
  requesterDid: string;
  requesterHandle: string;
  currentOwnerHandle: string;
  eligibleAt: number;
  viewerIsRequester: boolean;
}

interface ClaimPageProps {
  host: AccountHost | null;
  claim: AccountHostClaim | null;
  authority: AccountHostClaimAuthority | null;
  state: ClaimState;
  activeHandle: string | null;
  error: string | null;
  account: ReturnType<typeof buildAccountMenuProps>;
  dnsChallenge: Extract<InspectedHostDnsChallengeResult, { ok: true }> | null;
  dnsToken: string | null;
  dnsFailure: HostDnsChallengeVerificationFailureReason | null;
  contactMethod: HostContactMethodState;
  emailToken: string | null;
  emailTokenFailure: HostContactEmailVerificationFailureReason | null;
  emailSent: HostEmailSentState | null;
  recovery: HostClaimRecoveryView | null;
  directoryListing: boolean;
  detectedLookup: boolean;
  transferContext: ResolvedHostOwnerTransferContext | null;
  repairingClaim: boolean;
  claimProofMethod: HostClaimProofMethod | null;
  emailClaimDnsPurpose: HostClaimDnsPurpose;
}

export const handler = define.handlers({
  async GET(ctx) {
    const capturedEmailToken = captureHostClaimEmailToken(
      ctx.url,
      ctx.params.host,
    );
    if (capturedEmailToken) return capturedEmailToken;

    const legacyEmailLink = stripLegacyHostClaimToken(ctx.url);
    if (legacyEmailLink) return legacyEmailLink;

    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      (err) => appviewUnavailable("host claim page", err),
    );
    if (proxied) return proxied;

    const limited = await enforceDurableRateLimit(ctx.req, {
      scope: "host-claim",
      capacity: 10,
      refillMs: 60_000,
    });
    if (limited) return limited;

    const hostId = decodeURIComponent(ctx.params.host).toLowerCase();
    const host = await getAccountHost(hostId).catch(() => null);
    if (!host) {
      return ctx.render(
        <HostClaimPage
          host={null}
          claim={null}
          authority={null}
          state="error"
          activeHandle={ctx.state.user?.handle ?? null}
          error="Host not found."
          account={buildAccountMenuProps(ctx.state)}
          dnsChallenge={null}
          dnsToken={null}
          dnsFailure={null}
          contactMethod={{ status: "not-offered" }}
          emailToken={null}
          emailTokenFailure={null}
          emailSent={null}
          recovery={null}
          directoryListing
          detectedLookup={false}
          transferContext={null}
          repairingClaim={false}
          claimProofMethod={null}
          emailClaimDnsPurpose={null}
        />,
        { status: 404 },
      );
    }
    const transferResolution = await loadTransferContext(ctx.url, host.host);
    if (!transferResolution.ok && transferResolution.reason !== "missing") {
      return invalidHostTransferResponse(
        hostTransferFailureMessage(transferResolution.reason),
      );
    }
    const transferContext = transferResolution.ok
      ? transferResolution.value
      : null;
    if (!ctx.state.user) {
      return redirectToSignin(host, ctx.url, transferContext);
    }
    if (
      !await getSessionForCapabilities(
        ctx.state.user.did,
        HOST_MANAGEMENT_CAPABILITIES,
        {
          quiet: true,
        },
      )
    ) {
      return redirectToSignin(host, ctx.url, transferContext);
    }
    const dnsToken = ctx.url.searchParams.get("dns_token")?.trim() || null;
    const dnsFailure = readDnsFailureIntent(ctx.url);
    const page = await buildClaimPageProps(
      host,
      ctx.state.user,
      buildAccountMenuProps(ctx.state),
      transferContext,
      {
        error: ctx.url.searchParams.get("legacy_email") === "1"
          ? "This email link no longer works. Choose how to prove it again."
          : null,
        dnsToken,
        dnsFailure,
        emailToken: readHostClaimEmailToken(ctx.req),
        directoryListing: readDirectoryListingIntent(ctx.url),
        detectedLookup: readDetectedLookupIntent(ctx.url),
      },
    );
    const response = await ctx.render(<HostClaimPage {...page} />);
    if (
      (page.emailTokenFailure &&
        page.emailTokenFailure !== "account_mismatch") ||
      (page.emailToken &&
        (page.state === "claimed-by-you" ||
          page.state === "claimed-by-other" ||
          page.state === "not-authorized"))
    ) {
      response.headers.append(
        "set-cookie",
        clearHostClaimEmailTokenCookie(host.host),
      );
    }
    if (
      dnsToken || ctx.url.searchParams.has("transfer_intent") ||
      ctx.url.searchParams.has("legacy_email") || page.emailToken ||
      page.emailTokenFailure
    ) {
      response.headers.set("cache-control", "no-store");
      response.headers.set("referrer-policy", "no-referrer");
      response.headers.set("x-robots-tag", "noindex, nofollow");
    }
    return response;
  },

  async POST(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      (err) => appviewUnavailable("host claim update", err),
    );
    if (proxied) return proxied;

    const hostId = decodeURIComponent(ctx.params.host).toLowerCase();
    const host = await getAccountHost(hostId).catch(() => null);
    if (!host) {
      return new Response("Host not found.", { status: 404 });
    }
    const transferResolution = await loadTransferContext(ctx.url, host.host);
    if (!transferResolution.ok && transferResolution.reason !== "missing") {
      return invalidHostTransferResponse(
        hostTransferFailureMessage(transferResolution.reason),
      );
    }
    const transferContext = transferResolution.ok
      ? transferResolution.value
      : null;
    if (!ctx.state.user) {
      return redirectToSignin(host, ctx.url, transferContext);
    }
    if (
      !await getSessionForCapabilities(
        ctx.state.user.did,
        HOST_MANAGEMENT_CAPABILITIES,
        {
          quiet: true,
        },
      )
    ) {
      return redirectToSignin(host, ctx.url, transferContext);
    }
    let form: FormData | null;
    try {
      form = await readFormDataRequestWithLimit(
        ctx.req,
        MAX_HOST_CLAIM_BODY_BYTES,
      );
    } catch (error) {
      return new Response(
        error instanceof RequestBodyTooLargeError
          ? "Request too large."
          : "Invalid request.",
        { status: error instanceof RequestBodyTooLargeError ? 413 : 400 },
      );
    }
    const action = textValue(form?.get("action"));
    const legacyEmailResponse = rejectLegacyHostClaimAction(action);
    if (legacyEmailResponse) return legacyEmailResponse;
    const limited = await enforceDurableRateLimit(ctx.req, {
      scope: action === "verify_dns"
        ? "host-claim-dns-check"
        : action === "finalize_recovery"
        ? "host-claim-dns-finalize"
        : action === "request_contact_email"
        ? "host-claim-email-send"
        : action === "confirm_contact_email"
        ? "host-claim-email-confirm"
        : "host-claim-update",
      capacity: action === "verify_dns" || action === "finalize_recovery" ||
          action === "confirm_contact_email"
        ? 30
        : 8,
      refillMs: 60 * 60_000,
    });
    if (limited) return limited;
    const listingSelection = transferContext
      ? undefined
      : readDirectoryListingSelection(form);
    const directoryListing = transferContext
      ? host.operatorListingOptIn !== false
      : listingSelection ?? readDirectoryListingIntent(ctx.url);
    const detectedLookup = readDetectedLookupIntent(ctx.url);
    if (action === "request_contact_email") {
      const existingClaim = await getAccountHostClaim(host.host).catch(() =>
        null
      );
      if (existingClaim || transferContext) {
        const page = await buildClaimPageProps(
          host,
          ctx.state.user,
          buildAccountMenuProps(ctx.state),
          transferContext,
          {
            error: existingClaim
              ? "This host has already been claimed. Use DNS to recover it, or to change who manages it."
              : "Email verification is available only for a host’s first claim.",
            directoryListing,
            detectedLookup,
          },
        );
        return ctx.render(<HostClaimPage {...page} />, { status: 409 });
      }
      const requested = await requestHostContactEmailChallenge(
        hostContactClaimTarget(host),
        ctx.state.user,
        trustedRequestOrigin(ctx.url, ctx.req.headers),
        claimPathForContext(
          host.host,
          directoryListing,
          detectedLookup,
          transferContext,
        ),
        devHostClaimEmailOptions(host.host),
      );
      const page = await buildClaimPageProps(
        host,
        ctx.state.user,
        buildAccountMenuProps(ctx.state),
        transferContext,
        {
          ...(requested.ok
            ? {
              emailSent: {
                maskedEmail: requested.maskedEmail,
                expiresAt: requested.expiresAt,
                previewUrl: requested.previewUrl ?? null,
              },
            }
            : {
              error: emailRequestFailureMessage(requested.reason),
              contactMethod: contactMethodForEmailRequestFailure(
                requested.reason,
              ),
            }),
          directoryListing,
          detectedLookup,
        },
      );
      const response = await ctx.render(<HostClaimPage {...page} />, {
        status: requested.ok
          ? 200
          : requested.reason === "lookup_error"
          ? 503
          : requested.reason === "rate_limited"
          ? 429
          : 409,
      });
      return hardenHostClaimProofResponse(response);
    }
    if (action === "confirm_contact_email") {
      if (transferContext) {
        return new Response(
          "Email verification cannot change a host’s managing account.",
          { status: 400, headers: { "cache-control": "no-store" } },
        );
      }
      const emailToken = readHostClaimEmailToken(ctx.req);
      const result = await submitHostContactEmailClaim({
        host,
        user: ctx.state.user,
        emailToken,
        operatorListingOptIn: listingSelection,
      });
      if (result.ok) {
        return completedHostContactEmailClaimResponse(result.host.host);
      }
      const emailFailure = isHostContactEmailVerificationFailureReason(
          result.reason,
        )
        ? result.reason
        : null;
      const page = await buildClaimPageProps(
        result.host ?? host,
        ctx.state.user,
        buildAccountMenuProps(ctx.state),
        transferContext,
        {
          error: emailFailure
            ? hostContactEmailVerificationFailureMessage(emailFailure)
            : result.reason === "already_claimed"
            ? "This host has already been claimed."
            : "This email link couldn’t finish the claim. Request a new one, or use DNS.",
          emailToken: emailToken || null,
          emailTokenFailure: emailFailure,
          directoryListing,
          detectedLookup,
        },
      );
      const response = await ctx.render(<HostClaimPage {...page} />, {
        status: 409,
      });
      if (emailFailure !== "account_mismatch") {
        response.headers.append(
          "set-cookie",
          clearHostClaimEmailTokenCookie(host.host),
        );
      }
      return hardenHostClaimProofResponse(response);
    }
    if (action === "finalize_recovery") {
      const finalDnsToken = textValue(form?.get("dns_token"));
      const finalized = await finalizeAccountHostEmailClaimRecovery(
        host.host,
        ctx.state.user,
        finalDnsToken,
      );
      if (finalized.ok) {
        return hardenHostClaimProofResponse(
          new Response(null, {
            status: 303,
            headers: {
              location: hostClaimManageLocation(
                finalized.host.host,
                true,
                true,
              ),
              "cache-control": "no-store",
            },
          }),
        );
      }
      const dnsFailure = isHostDnsChallengeVerificationFailureReason(
          finalized.reason,
        )
        ? finalized.reason
        : null;
      const reusableDnsToken = dnsFailure === "record_not_found" ||
          dnsFailure === "dns_unavailable" ||
          dnsFailure === "account_mismatch"
        ? finalDnsToken
        : null;
      const page = await buildClaimPageProps(
        host,
        ctx.state.user,
        buildAccountMenuProps(ctx.state),
        transferContext,
        {
          error: hostClaimRecoveryFailureMessage(
            finalized.reason,
            finalized.recovery,
          ),
          dnsToken: reusableDnsToken,
          dnsFailure,
          directoryListing,
          detectedLookup,
        },
      );
      const response = await ctx.render(<HostClaimPage {...page} />, {
        status: dnsFailure === "dns_unavailable" ? 503 : 409,
      });
      return hardenHostClaimProofResponse(response);
    }
    if (action === "request_dns") {
      const existingClaim = await getAccountHostClaim(host.host).catch(() =>
        null
      );
      let continuationDirectoryListing = directoryListing;
      if (existingClaim) {
        continuationDirectoryListing = host.operatorListingOptIn !== false;
        const [verifiedOwnerDid, pendingRecovery] = await Promise.all([
          verifiedAccountHostOwnerDid(host, existingClaim).catch(() => null),
          existingClaim.method === "pds_contact_email"
            ? getPendingAccountHostClaimRecovery(host.host).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (
          !hostClaimDnsRequestAllowed({
            claim: existingClaim,
            verifiedOwnerDid,
            currentDid: ctx.state.user.did,
            transferPreviousOwnerDid:
              transferContext?.intent.previousOwnerDid ?? null,
            pendingRecoveryRequesterDid: pendingRecovery?.requesterDid ?? null,
            pendingRecoveryEligibleAt: pendingRecovery?.eligibleAt ?? null,
            now: Date.now(),
          })
        ) {
          const page = await buildClaimPageProps(
            host,
            ctx.state.user,
            buildAccountMenuProps(ctx.state),
            transferContext,
            {
              error: pendingRecovery?.status === "pending"
                ? "A recovery is already under way. The current manager stays in charge during the review."
                : "This host has already been claimed.",
              directoryListing,
              detectedLookup,
            },
          );
          return ctx.render(<HostClaimPage {...page} />, { status: 409 });
        }
      }
      const requested = await requestHostDnsChallenge(
        { host: host.host },
        ctx.state.user,
      );
      if (!requested.ok) {
        const page = await buildClaimPageProps(
          host,
          ctx.state.user,
          buildAccountMenuProps(ctx.state),
          transferContext,
          {
            error: requested.reason === "rate_limited"
              ? "That’s too many DNS records at once. Try again in an hour."
              : "DNS isn’t available for this host.",
            directoryListing,
            detectedLookup,
          },
        );
        return ctx.render(<HostClaimPage {...page} />, { status: 409 });
      }
      const location = new URL(
        claimPathForContext(
          host.host,
          continuationDirectoryListing,
          detectedLookup,
          transferContext,
        ),
        ctx.url,
      );
      location.searchParams.set("dns_token", requested.verificationToken);
      return new Response(null, {
        status: 303,
        headers: {
          location: `${location.pathname}${location.search}`,
          "cache-control": "no-store",
          "referrer-policy": "no-referrer",
        },
      });
    }

    const dnsToken = textValue(form?.get("dns_token")) ||
      ctx.url.searchParams.get("dns_token")?.trim() || "";
    const isLocalDevClaim = action === "claim" &&
      hostSelfServiceClaimPolicy(host.host) === "local-dev";
    const isAtprotoIdentityClaim = action === "claim_identity" &&
      !transferContext;
    if (
      action !== "verify_dns" && !isLocalDevClaim &&
      !isAtprotoIdentityClaim
    ) {
      return new Response("Invalid host claim action.", {
        status: 400,
        headers: {
          "cache-control": "no-store",
          "content-type": "text/plain; charset=utf-8",
        },
      });
    }
    const strengtheningEmailClaim = action === "verify_dns" &&
      !transferContext &&
      (await getAccountHostClaim(host.host).catch(() => null))?.method ===
        "pds_contact_email";
    const pendingRecovery = action === "verify_dns" && strengtheningEmailClaim
      ? await getPendingAccountHostClaimRecovery(host.host).catch(() => null)
      : null;
    const startingEmailRecovery = pendingRecovery?.requesterDid ===
        ctx.state.user.did && pendingRecovery.status === "pending";
    const result = action === "verify_dns"
      ? await claimAccountHostWithDns(
        host.host,
        ctx.state.user,
        dnsToken,
        {
          ...(listingSelection == null
            ? {}
            : { operatorListingOptIn: listingSelection }),
          ...(transferContext ? { transfer: transferContext } : {}),
        },
      )
      : isAtprotoIdentityClaim
      ? await claimAccountHostWithAtprotoIdentity(
        host.host,
        ctx.state.user,
        listingSelection == null
          ? {}
          : { operatorListingOptIn: listingSelection },
      )
      : await claimAccountHost(
        host.host,
        ctx.state.user,
        listingSelection == null
          ? {}
          : { operatorListingOptIn: listingSelection },
      );
    if (result.ok) {
      return new Response(null, {
        status: 303,
        headers: {
          location: hostClaimManageLocation(
            result.host.host,
            !!transferContext,
            action === "verify_dns",
            strengtheningEmailClaim && !startingEmailRecovery,
          ),
        },
      });
    }
    if (result.reason === "recovery_pending") {
      const notificationAttemptedAt = Date.now();
      // `failed` is transient (for example a provider timeout) and may be
      // retried after the persistence lease expires. `unavailable` means the
      // original email evidence no longer matches and must remain terminal.
      const notificationReservation = result.recovery &&
          (result.recovery.notificationStatus === "pending" ||
            result.recovery.notificationStatus === "failed")
        ? await reserveAccountHostClaimRecoveryNotification(
          host.host,
          result.recovery.requesterDid,
          { now: notificationAttemptedAt },
        ).catch(() => null)
        : null;
      if (notificationReservation) {
        const notificationRecovery = notificationReservation.recovery;
        const notification = notificationReservation.expectedEmailFingerprint
          ? await notifyHostContactEmailOfDnsRecovery(
            hostContactClaimTarget(host),
            {
              currentClaimantHandle: notificationRecovery.currentOwnerHandle,
              requestingHandle: notificationRecovery.requesterHandle,
              requestingDid: notificationRecovery.requesterDid,
              eligibleAt: notificationRecovery.eligibleAt,
            },
            notificationReservation.expectedEmailFingerprint,
            devHostClaimEmailOptions(host.host),
          ).catch(() => ({
            ok: false as const,
            reason: "delivery_failed" as const,
          }))
          : { ok: false as const, reason: "contact_changed" as const };
        await recordAccountHostClaimRecoveryNotification(
          host.host,
          notificationRecovery.requesterDid,
          notification.ok
            ? {
              status: "sent",
              deliveryId: notification.deliveryId,
              emailFingerprint: notification.emailFingerprint,
              attemptedAt: notificationAttemptedAt,
            }
            : {
              status: notification.reason === "contact_unavailable" ||
                  notification.reason === "contact_changed"
                ? "unavailable"
                : "failed",
              attemptedAt: notificationAttemptedAt,
            },
        ).catch(() => null);
      }
      return new Response(null, {
        status: 303,
        headers: {
          location: claimPathForContext(
            host.host,
            directoryListing,
            detectedLookup,
          ),
          "cache-control": "no-store",
          "referrer-policy": "no-referrer",
        },
      });
    }
    const dnsFailure = isHostDnsChallengeVerificationFailureReason(
        result.reason,
      )
      ? result.reason
      : null;
    const page = await buildClaimPageProps(
      result.host ?? host,
      ctx.state.user,
      buildAccountMenuProps(ctx.state),
      transferContext,
      {
        error: dnsFailure
          ? hostDnsChallengeVerificationFailureMessage(dnsFailure)
          : result.reason === "already_claimed"
          ? "This host has already been claimed."
          : result.reason === "not_authorized"
          ? "This account can’t claim this host or change who manages it."
          : result.reason === "dns_required"
          ? "Prove that you control this domain with a DNS record."
          : "This host can’t be claimed yet.",
        dnsToken: action === "verify_dns" ? dnsToken : null,
        dnsFailure,
        directoryListing,
        detectedLookup,
      },
    );
    return await ctx.render(<HostClaimPage {...page} />, {
      status: hostClaimFailureStatus(result.reason),
    });
  },
});

export function hostClaimFailureStatus(
  reason: Extract<AccountHostClaimResult, { ok: false }>["reason"],
): 403 | 409 | 503 {
  if (reason === "dns_unavailable") return 503;
  if (
    isHostDnsChallengeVerificationFailureReason(reason) ||
    reason === "already_claimed" || reason === "dns_required"
  ) return 409;
  return 403;
}

export function hostClaimManageLocation(
  host: string,
  transferred: boolean,
  usedDns = true,
  strengthened = false,
): string {
  const search = new URLSearchParams({
    [transferred ? "transferred" : strengthened ? "strengthened" : "claimed"]:
      "1",
  });
  if (usedDns) search.set("dns", "1");
  return `/hosts/${encodeURIComponent(host)}/manage?${search}`;
}

export function hostClaimDnsRequestAllowed(
  input: {
    claim: AccountHostClaim;
    verifiedOwnerDid: string | null;
    currentDid: string;
    transferPreviousOwnerDid: string | null;
    pendingRecoveryRequesterDid?: string | null;
    pendingRecoveryEligibleAt?: number | null;
    now?: number;
  },
): boolean {
  if (input.transferPreviousOwnerDid) {
    return input.claim.claimantDid === input.transferPreviousOwnerDid &&
      input.claim.claimantDid !== input.currentDid;
  }
  if (input.claim.method === "pds_contact_email") {
    // A different account may begin DNS recovery. The current email-derived
    // owner may also upgrade to DNS, superseding any pending recovery.
    if (input.claim.claimantDid === input.currentDid) return true;
    if (!input.pendingRecoveryRequesterDid) return true;
    return input.pendingRecoveryRequesterDid === input.currentDid &&
      (input.pendingRecoveryEligibleAt ?? Number.POSITIVE_INFINITY) <=
        (input.now ?? Date.now());
  }
  return input.claim.claimantDid === input.currentDid &&
    input.verifiedOwnerDid !== input.currentDid;
}

function appviewUnavailable(scope: string, err: unknown): Response {
  console.error(`[appview] ${scope} proxy failed:`, err);
  return new Response("Host claiming is temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}

function hardenHostClaimProofResponse(response: Response): Response {
  response.headers.set("cache-control", "no-store");
  response.headers.set("referrer-policy", "no-referrer");
  response.headers.set("x-robots-tag", "noindex, nofollow");
  return response;
}

async function buildClaimPageProps(
  host: AccountHost,
  user: { did: string; handle: string },
  account: ReturnType<typeof buildAccountMenuProps>,
  transferContext: ResolvedHostOwnerTransferContext | null,
  feedback: {
    error?: string | null;
    dnsToken?: string | null;
    dnsFailure?: HostDnsChallengeVerificationFailureReason | null;
    emailToken?: string | null;
    emailTokenFailure?: HostContactEmailVerificationFailureReason | null;
    emailSent?: HostEmailSentState | null;
    contactMethod?: HostContactMethodState;
    directoryListing?: boolean;
    detectedLookup?: boolean;
  } = {},
): Promise<ClaimPageProps> {
  const [claim, authority, pendingRecovery] = await Promise.all([
    getAccountHostClaim(host.host).catch(() => null),
    resolveAccountHostClaimAuthority(host).catch(() => null),
    getPendingAccountHostClaimRecovery(host.host).catch(() => null),
  ]);
  const verifiedClaimOwnerDid = claim
    ? await verifiedAccountHostOwnerDid(host, claim).catch(() => null)
    : null;
  let state: ClaimState = "not-claimable";
  const dnsToken = feedback.dnsToken?.trim() || null;
  let dnsFailure = feedback.dnsFailure ?? null;
  let dnsChallenge:
    | Extract<InspectedHostDnsChallengeResult, { ok: true }>
    | null = null;
  let claimProofMethod: HostClaimProofMethod | null = null;
  const emailToken = feedback.emailToken?.trim() || null;
  let emailTokenFailure = feedback.emailTokenFailure ?? null;
  let emailTokenIsReady = false;
  let contactMethod: HostContactMethodState = feedback.contactMethod ?? {
    status: "not-offered",
  };
  if (
    dnsToken &&
    (!dnsFailure || dnsFailure === "record_not_found" ||
      dnsFailure === "dns_unavailable")
  ) {
    const inspected = await inspectHostDnsChallenge(
      { host: host.host },
      user,
      dnsToken,
    ).catch(() => ({ ok: false as const, reason: "invalid" as const }));
    if (inspected.ok) dnsChallenge = inspected;
    else dnsFailure = inspected.reason;
  }
  if (emailToken && !emailTokenFailure && !claim && !transferContext) {
    const inspected = await inspectHostContactEmailChallenge(
      hostContactClaimTarget(host),
      user,
      emailToken,
      devHostClaimEmailOptions(host.host),
    ).catch(() => ({ ok: false as const, reason: "invalid" as const }));
    if (inspected.ok) emailTokenIsReady = true;
    else {
      emailTokenFailure = inspected.reason;
      if (inspected.reason !== "account_mismatch") {
        contactMethod = { status: "retry" };
      }
    }
  }
  const repairingClaim = !transferContext && !!claim &&
    claim.claimantDid === user.did && verifiedClaimOwnerDid !== user.did;
  const validTransfer = !!transferContext && !!claim &&
    claim.claimantDid === transferContext.intent.previousOwnerDid &&
    claim.claimantDid !== user.did;
  const emailRecoveryCandidate = !transferContext && !!claim &&
    claim.method === "pds_contact_email" && claim.claimantDid !== user.did;
  const emailOwnerDnsUpgrade = !transferContext && !!claim &&
    claim.method === "pds_contact_email" && claim.claimantDid === user.did;
  const emailClaimDnsPurpose: HostClaimDnsPurpose = emailRecoveryCandidate
    ? "recover"
    : emailOwnerDnsUpgrade
    ? "strengthen"
    : null;
  const activeRecovery = pendingRecovery?.status === "pending"
    ? pendingRecovery
    : null;
  const recoveryView: HostClaimRecoveryView | null = activeRecovery
    ? {
      requesterDid: activeRecovery.requesterDid,
      requesterHandle: activeRecovery.requesterHandle,
      currentOwnerHandle: activeRecovery.currentOwnerHandle,
      eligibleAt: activeRecovery.eligibleAt,
      viewerIsRequester: activeRecovery.requesterDid === user.did,
    }
    : null;
  if (
    recoveryView?.requesterDid === user.did &&
    recoveryView.eligibleAt <= Date.now()
  ) {
    state = "recovery-ready";
  } else if (recoveryView?.requesterDid === user.did) {
    state = "recovery-pending";
  } else if (recoveryView && claim?.claimantDid !== user.did) {
    // Do not offer another claimant a DNS challenge while one recovery owns
    // the pending slot. The email-derived current owner is still allowed to
    // supersede it with fresh DNS below.
    state = "recovery-pending";
  } else if (validTransfer || repairingClaim || emailRecoveryCandidate) {
    state = dnsChallenge ? "dns" : "verification";
  } else if (emailOwnerDnsUpgrade && dnsChallenge) {
    state = "dns";
  } else if (verifiedClaimOwnerDid === user.did) {
    state = "claimed-by-you";
  } else if (verifiedClaimOwnerDid) {
    state = "claimed-by-other";
  } else if (claim) {
    state = "not-authorized";
  } else if (hostSelfServiceClaimPolicy(host.host) === "local-dev") {
    const proof = verifyHostClaimDomainProof(host, user);
    if (proof.ok) {
      state = "ready";
      claimProofMethod = proof.method;
    } else {
      state = "not-claimable";
    }
  } else {
    const identityProof = await verifyAtprotoHostClaimDomainProof(host, user);
    if (identityProof.ok) {
      state = "ready";
      claimProofMethod = identityProof.method;
    } else if (emailTokenIsReady) {
      state = "email-token";
    } else if (feedback.emailSent) {
      state = "email-sent";
    } else {
      state = dnsChallenge ? "dns" : "verification";
    }
  }
  if (
    !feedback.contactMethod && !emailTokenFailure && !claim &&
    !transferContext && state === "verification"
  ) {
    try {
      const availability = await getHostContactEmailAvailability(
        hostContactClaimTarget(host),
        devHostClaimEmailOptions(host.host),
      );
      contactMethod = availability.status === "available"
        ? {
          status: "available",
          maskedEmail: availability.maskedEmail,
          deliveryConfigured: availability.deliveryConfigured,
        }
        : availability.status === "lookup_error"
        ? { status: "lookup-error" }
        : { status: "unavailable" };
    } catch {
      contactMethod = { status: "lookup-error" };
    }
  }
  return {
    host,
    claim,
    authority,
    state,
    activeHandle: user.handle,
    error: feedback.error ??
      (emailTokenFailure
        ? hostContactEmailVerificationFailureMessage(emailTokenFailure)
        : dnsFailure
        ? hostDnsChallengeVerificationFailureMessage(dnsFailure)
        : null),
    account,
    dnsChallenge,
    dnsToken,
    dnsFailure,
    contactMethod,
    emailToken,
    emailTokenFailure,
    emailSent: feedback.emailSent ?? null,
    recovery: recoveryView,
    directoryListing: feedback.directoryListing ?? true,
    detectedLookup: feedback.detectedLookup ?? false,
    transferContext,
    repairingClaim,
    claimProofMethod,
    emailClaimDnsPurpose,
  };
}

function hostContactClaimTarget(
  host: Pick<AccountHost, "host" | "displayName" | "serviceEndpoint">,
) {
  return {
    host: host.host,
    displayName: host.displayName,
    serviceEndpoint: host.serviceEndpoint,
  };
}

interface HostContactEmailClaimSubmissionDependencies {
  prepare?: typeof prepareHostContactEmailChallenge;
  claim?: typeof claimAccountHostWithContactEmailEvidence;
}

/** Complete first-use contact-email proof, while allowing the ownership layer
 * to recognize a sequential replay after a successful response was lost. */
export async function submitHostContactEmailClaim(
  input: {
    host: AccountHost;
    user: { did: string; handle: string };
    emailToken: string;
    operatorListingOptIn?: boolean;
  },
  dependencies: HostContactEmailClaimSubmissionDependencies = {},
): Promise<AccountHostClaimResult> {
  const prepare = dependencies.prepare ?? prepareHostContactEmailChallenge;
  const claim = dependencies.claim ?? claimAccountHostWithContactEmailEvidence;
  const proof = await prepare(
    hostContactClaimTarget(input.host),
    input.user,
    input.emailToken,
    devHostClaimEmailOptions(input.host.host),
  );
  if (!proof.ok && proof.reason !== "already_used") {
    return {
      ok: false,
      reason: proof.reason,
      host: input.host,
    };
  }
  // First use retains the freshly checked proof. A consumed token is delegated
  // raw so the wrapper can match it to stored, account-bound completion
  // evidence without weakening any other failure path.
  return await claim(
    input.host.host,
    input.user,
    proof.ok ? proof : input.emailToken,
    input.operatorListingOptIn == null
      ? {}
      : { operatorListingOptIn: input.operatorListingOptIn },
  );
}

export function completedHostContactEmailClaimResponse(
  host: string,
): Response {
  return hardenHostClaimProofResponse(
    new Response(null, {
      status: 303,
      headers: {
        location: hostClaimManageLocation(host, false, false),
        "set-cookie": clearHostClaimEmailTokenCookie(host),
        "cache-control": "no-store",
      },
    }),
  );
}

function emailRequestFailureMessage(
  reason:
    | "contact_unavailable"
    | "lookup_error"
    | "delivery_unavailable"
    | "rate_limited"
    | "delivery_failed",
): string {
  switch (reason) {
    case "lookup_error":
      return "We couldn’t check this host’s contact email. Try again, or use DNS.";
    case "contact_unavailable":
      return "This host no longer lists the same contact email. Try again, or use DNS.";
    case "delivery_unavailable":
      return "We can’t send email right now. Use DNS, or try again later.";
    case "rate_limited":
      return "Wait a minute, then try again. After several tries you may have to wait an hour, or you can use DNS.";
    case "delivery_failed":
      return "We couldn’t send the email. Try again, or use DNS.";
  }
}

function contactMethodForEmailRequestFailure(
  reason:
    | "contact_unavailable"
    | "lookup_error"
    | "delivery_unavailable"
    | "rate_limited"
    | "delivery_failed",
): HostContactMethodState {
  return reason === "contact_unavailable"
    ? { status: "unavailable" }
    : reason === "lookup_error"
    ? { status: "lookup-error" }
    : { status: "retry" };
}

function hostClaimRecoveryFailureMessage(
  reason:
    | "not_found"
    | "not_requester"
    | "not_ready"
    | "expired"
    | "owner_changed"
    | "fresh_dns_required"
    | HostDnsChallengeVerificationFailureReason,
  recovery?: AccountHostClaimRecovery,
): string {
  if (
    isHostDnsChallengeVerificationFailureReason(reason) &&
    reason !== "expired"
  ) {
    return hostDnsChallengeVerificationFailureMessage(reason);
  }
  switch (reason) {
    case "not_found":
      return "This recovery no longer exists. Start again with a new DNS record.";
    case "not_requester":
      return "Switch to the account that started this recovery.";
    case "not_ready":
      return "The 48-hour review isn’t over yet.";
    case "expired":
      return recovery?.status === "pending" && recovery.expiresAt > Date.now()
        ? hostDnsChallengeVerificationFailureMessage("expired")
        : "This recovery expired. Start again with a new DNS record.";
    case "owner_changed":
      return "The manager changed after this recovery began. Start again if you still need to.";
    case "fresh_dns_required":
      return "The review is over, so you need a new DNS record to finish.";
  }
}

function formatClaimTime(value: number): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

function redirectToSignin(
  host: AccountHost,
  url: URL,
  transferContext: ResolvedHostOwnerTransferContext | null,
): Response {
  return new Response(null, {
    status: 303,
    headers: {
      location: hostClaimAuthorizationHref(
        host,
        url,
        transferContext ? "host_transfer" : "host_claim",
      ),
    },
  });
}

export function hostClaimAuthorizationHref(
  host: Pick<AccountHost, "host" | "displayName">,
  url: URL,
  action: "host_claim" | "host_transfer" = "host_claim",
): string {
  return oauthSigninUrl({
    next: `/hosts/${encodeURIComponent(host.host)}/claim${url.search}`,
    action,
    capabilities: HOST_MANAGEMENT_CAPABILITIES,
    name: host.displayName,
  });
}

function HostClaimPage(props: ClaimPageProps) {
  const { host, state, error, account, dnsChallenge } = props;
  const { transferContext, detectedLookup, directoryListing } = props;
  // Once a record or an email is on screen, going back means choosing again.
  const choosingAgain = state === "dns" || state === "email-sent" ||
    (state === "recovery-ready" && !!dnsChallenge);
  const backHref = !host ? "/hosts" : choosingAgain
    ? claimPathForContext(
      host.host,
      directoryListing,
      detectedLookup,
      transferContext,
    )
    : detectedLookup
    ? "/hosts/claim"
    : `/hosts/${encodeURIComponent(host.host)}`;
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} active="hosts" />
        <main class="page page-screen" id="main-content">
          <article class="screen claim">
            <div class="screen-bar">
              <a href={backHref} class="back">{host ? "Back" : "Hosts"}</a>
              <span class="screen-title">{claimScreenTitle(props)}</span>
            </div>
            {host
              ? (
                <div class="screen-body">
                  {error && (
                    <p class="notice notice-bad" role="alert">{error}</p>
                  )}
                  <header class="product">
                    <HostMark host={host} size="4.6rem" />
                    <div>
                      <h1>{host.displayName}</h1>
                      {host.displayName !== host.host && (
                        <p class="product-domain">{breakAtDots(host.host)}</p>
                      )}
                    </div>
                  </header>
                  <p
                    class="claim-lead"
                    role={state === "email-sent" ? "status" : undefined}
                  >
                    {hostClaimIntroCopy({
                      state,
                      transferring: !!transferContext,
                      repairing: props.repairingClaim,
                      claimProofMethod: props.claimProofMethod,
                      emailClaimDnsPurpose: props.emailClaimDnsPurpose,
                      recoveryIsYours: props.recovery?.viewerIsRequester,
                      ownerUnknown: !props.authority?.did,
                      host: host.host,
                    })}
                  </p>
                  <ClaimBody {...props} host={host} />
                  <ClaimTechnicalDetails host={host} />
                </div>
              )
              : (
                <div class="screen-body">
                  <div class="screen-hero">
                    <h1>We don’t know this host.</h1>
                    <p>Check the address, or look it up.</p>
                  </div>
                  <a class="gel gel-block" href="/hosts/claim">
                    Find Your Host
                  </a>
                </div>
              )}
          </article>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

function claimScreenTitle(
  { state, transferContext, repairingClaim, emailClaimDnsPurpose }:
    ClaimPageProps,
): string {
  if (state === "dns") return "DNS Record";
  if (state === "email-sent") return "Check Email";
  if (state === "recovery-pending" || state === "recovery-ready") {
    return "Recover Host";
  }
  if (state === "verification") {
    if (transferContext) return "New Manager";
    if (repairingClaim) return "Restore Access";
    if (emailClaimDnsPurpose === "recover") return "Recover Host";
  }
  return "Claim Host";
}

export function hostClaimIntroCopy(
  input: {
    state: ClaimState;
    transferring?: boolean;
    repairing?: boolean;
    claimProofMethod?: HostClaimProofMethod | null;
    emailClaimDnsPurpose?: HostClaimDnsPurpose;
    recoveryIsYours?: boolean;
    ownerUnknown?: boolean;
    host?: string;
  },
): string {
  if (input.state === "claimed-by-you") {
    return "You manage this host. You can change its details at any time.";
  }
  if (input.state === "claimed-by-other") {
    return "Someone already manages this host.";
  }
  if (input.state === "not-authorized") {
    return input.ownerUnknown
      ? "This host is already claimed, but we can’t confirm who manages it right now. Nothing has changed. Try again later."
      : "This host is already claimed, and this account can’t manage it.";
  }
  if (input.state === "recovery-pending") {
    return input.recoveryIsYours
      ? "You’ve proven control of this domain. The current manager stays in charge during a 48-hour review."
      : "Someone has proven control of this domain. The current manager stays in charge during a 48-hour review, and nobody else can start a recovery until it ends.";
  }
  if (input.state === "recovery-ready") {
    return "The 48-hour review is over. Check one new DNS record, and this account takes over.";
  }
  if (input.transferring) {
    return "Prove that you control this domain, and this account takes over. Until then, nothing changes.";
  }
  if (input.emailClaimDnsPurpose === "recover") {
    return "If you control this domain, you can take over with DNS. The current manager stays in charge during a 48-hour review, then you finish with one more record.";
  }
  if (input.emailClaimDnsPurpose === "strengthen") {
    return "You claimed this host by email. A DNS record is stronger proof that it’s yours.";
  }
  if (input.repairing) {
    return "We can’t confirm your claim right now. Prove that you control this domain to manage it again.";
  }
  if (input.state === "ready") {
    return input.claimProofMethod === "atproto_handle"
      ? `Your handle is ${
        input.host ?? "this host’s domain"
      }, so there’s nothing more to prove.`
      : "This is a local .test host, so there’s nothing to prove.";
  }
  if (input.state === "email-token") {
    return "Your link works. Claim this host, and you can correct its details.";
  }
  if (input.state === "email-sent") {
    return "Open the link we sent to this host’s contact address to finish.";
  }
  if (input.state === "dns") {
    return "One record on your domain proves that you run this host.";
  }
  if (input.state === "not-claimable") {
    return "This host has to be claimed with a DNS record. Its handle and contact email can’t be used.";
  }
  return "We filled in this host’s details from public pages. Prove that you run it, and you can correct them.";
}

/** What to do next, one job at a time. */
function ClaimBody(
  {
    host,
    claim,
    authority,
    state,
    activeHandle,
    dnsChallenge,
    dnsToken,
    dnsFailure,
    contactMethod,
    emailToken,
    emailTokenFailure,
    emailSent,
    recovery,
    directoryListing,
    detectedLookup,
    transferContext,
    repairingClaim,
    claimProofMethod,
    emailClaimDnsPurpose,
  }: ClaimPageProps & { host: AccountHost },
) {
  const firstClaim = !transferContext && !claim;
  const managePath = `/hosts/${encodeURIComponent(host.host)}/manage`;
  const switchHref = (
    token: string | null = null,
    transfer: ResolvedHostOwnerTransferContext | null = null,
  ) =>
    switchAccountHref(host, directoryListing, detectedLookup, transfer, token);
  if (
    (state === "recovery-pending" || state === "recovery-ready") && recovery
  ) {
    const ready = state === "recovery-ready";
    return (
      <>
        {recovery.viewerIsRequester && (
          <dl class="list claim-facts">
            <ClaimFact
              label="Manager Now"
              value={`@${recovery.currentOwnerHandle}`}
            />
            <ClaimFact
              label="New Manager"
              value={`@${recovery.requesterHandle}`}
            />
            <ClaimFact
              label={ready ? "Review Ended" : "Review Ends"}
              value={formatClaimTime(recovery.eligibleAt)}
            />
          </dl>
        )}
        {recovery.viewerIsRequester && !ready && (
          <p class="list-note">
            Come back when the review ends. You’ll add one new DNS record to
            finish.
          </p>
        )}
        {ready && (dnsToken && dnsChallenge
          ? (
            <form method="POST" data-submit-once="true">
              <input type="hidden" name="action" value="finalize_recovery" />
              <input type="hidden" name="dns_token" value={dnsToken} />
              <DnsRecord challenge={dnsChallenge} />
              <ClaimButton pending="Checking DNS…">
                Verify and Take Over
              </ClaimButton>
            </form>
          )
          : (
            <form method="POST" data-submit-once="true">
              <ClaimButton action="request_dns" pending="Getting your record…">
                Get a New DNS Record
              </ClaimButton>
            </form>
          ))}
        <ClaimAccount
          title="Logged in As"
          handle={activeHandle}
          href={switchHref(dnsToken)}
        />
      </>
    );
  }
  if (state === "claimed-by-you") {
    const byEmail = claim?.method === "pds_contact_email";
    const manage = (
      <a
        class={`gel gel-block${recovery ? " gel-silver" : ""}`}
        href={managePath}
      >
        Manage Host
      </a>
    );
    return (
      <>
        {recovery && (
          <p class="notice notice-bad">
            Another account has proven that it controls this domain, and can
            take over after{" "}
            {formatClaimTime(recovery.eligibleAt)}. To stop that, verify with
            DNS from this account.
          </p>
        )}
        <dl class="list claim-facts">
          <ClaimFact label="Managed By" value={`@${claim?.claimantHandle}`} />
          <ClaimFact
            label="In the Directory"
            value={host.operatorListingOptIn === false ? "Hidden" : "Shown"}
          />
        </dl>
        {!recovery && manage}
        {byEmail && (
          <form method="POST" data-submit-once="true">
            <ClaimButton
              action="request_dns"
              pending="Getting your record…"
              silver={!recovery}
            >
              Verify with DNS
            </ClaimButton>
            {!recovery && (
              <p class="list-note">
                You claimed this host by email. Someone else who controls its
                domain could still take over with DNS, so it’s safer to verify
                that way too.
              </p>
            )}
          </form>
        )}
        {recovery && manage}
      </>
    );
  }
  if (state === "claimed-by-other") {
    return (
      <>
        <dl class="list claim-facts">
          <ClaimFact label="Managed By" value={`@${claim?.claimantHandle}`} />
          <ClaimFact label="Logged in As" value={`@${activeHandle}`} />
        </dl>
        <a class="gel gel-block" href={switchHref()}>Use Another Account</a>
        <p class="list-note">
          Not your account? Whoever runs @{claim?.claimantHandle}{" "}
          can hand the host over from their Manage Host page.
        </p>
      </>
    );
  }
  if (state === "ready") {
    return (
      <form method="POST" data-submit-once="true">
        <input
          type="hidden"
          name="action"
          value={claimProofMethod === "atproto_handle"
            ? "claim_identity"
            : "claim"}
        />
        <ClaimAccount
          title="Once It’s Yours"
          handle={activeHandle}
          href={switchHref()}
          listing={directoryListing}
        />
        <ClaimButton pending="Claiming…">Claim This Host</ClaimButton>
      </form>
    );
  }
  if (state === "email-token" && emailToken) {
    return (
      <form method="POST" data-submit-once="true">
        <input type="hidden" name="action" value="confirm_contact_email" />
        <ClaimAccount
          title="Once It’s Yours"
          handle={activeHandle}
          href={switchHref()}
          note={emailTokenFailure === "account_mismatch"
            ? "Use the account that asked for this email."
            : undefined}
          listing={directoryListing}
        />
        <ClaimButton pending="Checking your link…">Claim This Host</ClaimButton>
      </form>
    );
  }
  if (state === "email-sent" && emailSent) {
    return (
      <>
        <dl class="list claim-facts">
          <ClaimFact label="Sent To" value={emailSent.maskedEmail} />
          <ClaimFact
            label="Works Until"
            value={formatClaimTime(emailSent.expiresAt)}
          />
        </dl>
        <p class="list-note">
          The link only works for the account below. If nothing arrives, wait a
          minute, then go back and send another.
        </p>
        {emailSent.previewUrl && (
          <div class="list claim-preview">
            <a class="cell cell-go" href={emailSent.previewUrl}>
              <span class="cell-main">Open Local Email Preview</span>
            </a>
          </div>
        )}
        <ClaimAccount
          title="Who Will Manage It"
          handle={activeHandle}
          href={switchHref()}
        />
        <form method="POST" data-submit-once="true">
          <ListingChoiceSoFar on={directoryListing} />
          <ClaimButton
            action="request_dns"
            pending="Getting your record…"
            silver
          >
            Use DNS Instead
          </ClaimButton>
        </form>
      </>
    );
  }
  if (state === "dns" && dnsToken && dnsChallenge) {
    return (
      <form method="POST" data-submit-once="true">
        <input type="hidden" name="action" value="verify_dns" />
        <input type="hidden" name="dns_token" value={dnsToken} />
        <DnsRecord challenge={dnsChallenge} />
        <ClaimAccount
          title={firstClaim ? "Once It’s Yours" : "Who Will Manage It"}
          handle={activeHandle}
          href={switchHref(dnsToken, transferContext)}
          note={dnsFailure === "account_mismatch"
            ? "Use the account that started this."
            : undefined}
          listing={firstClaim ? directoryListing : undefined}
        />
        <ClaimButton pending="Checking DNS…">
          {transferContext
            ? "Verify and Change Manager"
            : repairingClaim
            ? "Verify and Restore Access"
            : emailClaimDnsPurpose === "recover"
            ? "Verify and Start Recovery"
            : emailClaimDnsPurpose === "strengthen"
            ? "Verify with DNS"
            : "Verify and Claim"}
        </ClaimButton>
      </form>
    );
  }
  if (state === "verification") {
    const choosing = firstClaim && contactMethod.status !== "not-offered";
    return (
      <form method="POST" data-submit-once="true">
        {firstClaim && <ListingChoiceSoFar on={directoryListing} />}
        {choosing
          ? (
            <fieldset class="claim-ways">
              <legend class="list-title">How Will You Prove It?</legend>
              <div class="list">
                <label class="cell">
                  <span class="cell-main">
                    DNS Record
                    <small>
                      Recommended. Add a short record to your domain.
                    </small>
                  </span>
                  <input
                    type="radio"
                    name="action"
                    value="request_dns"
                    checked
                  />
                </label>
                <ContactEmailWay
                  contactMethod={contactMethod}
                  retryHref={claimPathForContext(
                    host.host,
                    directoryListing,
                    detectedLookup,
                  )}
                />
              </div>
              <p class="list-note">
                You’ll still need DNS to change who manages this host, or to
                recover it.
              </p>
            </fieldset>
          )
          : <input type="hidden" name="action" value="request_dns" />}
        <ClaimAccount
          title="Who Will Manage It"
          handle={activeHandle}
          href={switchHref(
            dnsFailure === "account_mismatch" ? dnsToken : null,
            transferContext,
          )}
          note={emailTokenFailure === "account_mismatch"
            ? "Use the account that asked for this email."
            : dnsFailure === "account_mismatch"
            ? "Use the account that started this."
            : undefined}
        />
        <ClaimButton pending="One moment…">
          {choosing ? "Continue" : "Show DNS Record"}
        </ClaimButton>
      </form>
    );
  }
  if (state === "not-authorized") {
    if (!authority?.did) return null;
    return (
      <>
        <dl class="list claim-facts">
          <ClaimFact label="Belongs To" value={`@${authority.handle}`} />
          <ClaimFact label="Logged in As" value={`@${activeHandle}`} />
        </dl>
        <p class="list-note">
          If those are the same account, its ownership record needs a repair
          before you can make changes.
        </p>
        <a class="gel gel-block" href={switchHref()}>Use Another Account</a>
      </>
    );
  }
  return null;
}

/** Who ends up in charge, and whether people can find the host. */
function ClaimAccount(
  { title, handle, href, note, listing }: {
    title: string;
    handle: string | null;
    href: string;
    note?: string;
    listing?: boolean;
  },
) {
  return (
    <>
      <h2 class="list-title">{title}</h2>
      <div class="list">
        <a class="cell cell-go claim-account" href={href}>
          <span class="cell-main">
            @{handle}
            {(note || listing !== undefined) && (
              <small>{note ?? "Will manage this host."}</small>
            )}
          </span>
          <span class="cell-value">Change</span>
        </a>
        {listing !== undefined && (
          <label class="cell">
            <span class="cell-main">
              Show in the Directory
              <small>
                Anyone can find it under Hosts. You can change this later.
              </small>
            </span>
            <input
              type="checkbox"
              name="directory_listing"
              value="1"
              checked={listing}
            />
            <Switch />
          </label>
        )}
      </div>
      {listing !== undefined && (
        <input type="hidden" name="directory_listing_setting" value="1" />
      )}
    </>
  );
}

/** Earlier screens carry the directory choice along. The last one, where the
 * claim happens, shows the switch. */
function ListingChoiceSoFar({ on }: { on: boolean }) {
  return (
    <>
      <input type="hidden" name="directory_listing_setting" value="1" />
      {on && <input type="hidden" name="directory_listing" value="1" />}
    </>
  );
}

function ClaimButton(
  { action, pending, silver, children }: {
    action?: string;
    pending: string;
    silver?: boolean;
    children: ComponentChildren;
  },
) {
  return (
    <button
      type="submit"
      name={action && "action"}
      value={action}
      class={`gel gel-block${silver ? " gel-silver" : ""}`}
      data-pending-label={pending}
    >
      <span data-submit-once-label>{children}</span>
    </button>
  );
}

function DnsRecord(
  { challenge }: {
    challenge: Extract<InspectedHostDnsChallengeResult, { ok: true }>;
  },
) {
  return (
    <>
      <h2 class="list-title">Add This Record</h2>
      <dl class="list claim-record notranslate">
        <div class="cell">
          <dt>Type</dt>
          <dd>
            <code>TXT</code>
          </dd>
        </div>
        <div class="cell">
          <dt>Name</dt>
          <dd>
            <code>{challenge.recordName}</code>
            <CopyTextButton
              text={challenge.recordName}
              ariaLabel="Copy DNS record name"
              copiedAriaLabel="DNS record name copied"
              className="gel gel-silver gel-sm"
            />
          </dd>
        </div>
        <div class="cell">
          <dt>Value</dt>
          <dd>
            <code>{challenge.recordValue}</code>
            <CopyTextButton
              text={challenge.recordValue}
              ariaLabel="Copy DNS record value"
              copiedAriaLabel="DNS record value copied"
              className="gel gel-silver gel-sm"
            />
          </dd>
        </div>
      </dl>
      <p class="list-note">
        Add it where you manage your domain’s DNS, give it a few minutes, then
        verify. It’s good until{" "}
        {formatClaimTime(challenge.expiresAt)}, and you can remove it
        afterwards.
      </p>
    </>
  );
}

/** The second way to prove it: a link to the address the server itself lists. */
function ContactEmailWay(
  { contactMethod, retryHref }: {
    contactMethod: HostContactMethodState;
    retryHref: string;
  },
) {
  if (
    contactMethod.status === "available" && contactMethod.deliveryConfigured
  ) {
    return (
      <label class="cell">
        <span class="cell-main">
          Contact Email
          <small>
            We’ll send a link to{" "}
            {contactMethod.maskedEmail}, the address this host lists.
          </small>
        </span>
        <input type="radio" name="action" value="request_contact_email" />
      </label>
    );
  }
  return (
    <div class="cell claim-way-off" role="status">
      <span class="cell-main">
        Contact Email
        <small>
          {contactMethod.status === "available"
            ? "We can’t send email right now. Use DNS, or try again later."
            : contactMethod.status === "lookup-error"
            ? "We couldn’t look up this host’s email address. Use DNS, or check again."
            : contactMethod.status === "retry"
            ? "Email isn’t available just now. Use DNS, or check again later."
            : "This host doesn’t list an email address. Add one in its server settings, then check again."}
        </small>
      </span>
      {contactMethod.status !== "available" && (
        <a class="gel gel-silver gel-sm" href={retryHref}>Check Again</a>
      )}
    </div>
  );
}

function textValue(value: FormDataEntryValue | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Email links may be opened by scanners, another browser, or a signed-out
 * session. Capture the opaque proof once, remove it from browser-visible URLs,
 * and require a later account-bound POST before ownership changes.
 */
export function captureHostClaimEmailToken(
  url: URL,
  routeHost: string,
): Response | null {
  if (!url.searchParams.has("email_token")) return null;
  const rawToken = url.searchParams.get("email_token")?.trim() ?? "";
  const token = HOST_CLAIM_EMAIL_TOKEN_PATTERN.test(rawToken)
    ? rawToken
    : "invalid";
  const host = normalizeClaimCookieHost(routeHost);
  const clean = new URL(url);
  clean.searchParams.delete("email_token");
  const headers = new Headers({
    location: `${clean.pathname}${clean.search}`,
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex, nofollow",
  });
  if (host) {
    headers.append(
      "set-cookie",
      buildHostClaimEmailTokenCookie(host, token),
    );
  }
  return new Response(null, { status: 303, headers });
}

function readHostClaimEmailToken(req: Request): string {
  const cookie = req.headers.get("cookie");
  if (!cookie) return "";
  for (const part of cookie.split(";").map((value) => value.trim())) {
    if (!part.startsWith(`${HOST_CLAIM_EMAIL_TOKEN_COOKIE}=`)) continue;
    try {
      const value = decodeURIComponent(
        part.slice(HOST_CLAIM_EMAIL_TOKEN_COOKIE.length + 1),
      );
      return value.length <= 256 ? value : "";
    } catch {
      return "";
    }
  }
  return "";
}

function buildHostClaimEmailTokenCookie(host: string, token: string): string {
  const flags = [
    `Path=/hosts/${encodeURIComponent(host)}/claim`,
    `Max-Age=${HOST_CLAIM_EMAIL_TOKEN_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (!IS_DEV) flags.push("Secure");
  return `${HOST_CLAIM_EMAIL_TOKEN_COOKIE}=${encodeURIComponent(token)}; ${
    flags.join("; ")
  }`;
}

function clearHostClaimEmailTokenCookie(host: string): string {
  const flags = [
    `Path=/hosts/${encodeURIComponent(host)}/claim`,
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (!IS_DEV) flags.push("Secure");
  return `${HOST_CLAIM_EMAIL_TOKEN_COOKIE}=; ${flags.join("; ")}`;
}

function normalizeClaimCookieHost(value: string): string | null {
  try {
    const host = decodeURIComponent(value).trim().toLowerCase();
    return /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

function claimPathForContext(
  host: string,
  directoryListing = true,
  detectedLookup = false,
  transferContext: ResolvedHostOwnerTransferContext | null = null,
  dnsToken: string | null = null,
): string {
  const path = `/hosts/${encodeURIComponent(host)}/claim`;
  const search = new URLSearchParams({
    publish: directoryListing ? "1" : "0",
  });
  if (transferContext) search.set("transfer_intent", transferContext.token);
  if (dnsToken) search.set("dns_token", dnsToken);
  if (detectedLookup) search.set("from", "detected");
  return `${path}?${search}`;
}

function switchAccountHref(
  host: Pick<AccountHost, "host" | "displayName">,
  directoryListing: boolean,
  detectedLookup: boolean,
  transferContext: ResolvedHostOwnerTransferContext | null = null,
  dnsToken: string | null = null,
): string {
  const next = claimPathForContext(
    host.host,
    directoryListing,
    detectedLookup,
    transferContext,
    dnsToken,
  );
  return oauthAddAccountHref(oauthSigninUrl({
    next,
    action: transferContext ? "host_transfer" : "host_claim",
    capabilities: HOST_MANAGEMENT_CAPABILITIES,
    name: host.displayName,
  }));
}

async function loadTransferContext(
  url: URL,
  expectedHost: string,
): Promise<Awaited<ReturnType<typeof resolveHostOwnerTransferIntent>>> {
  return await resolveHostOwnerTransferIntent(
    url.searchParams.get("transfer_intent")?.trim() || null,
    expectedHost,
  );
}

function hostTransferFailureMessage(
  reason: "invalid" | "expired" | "host_mismatch" | "owner_changed",
): string {
  return reason === "expired"
    ? "This managing-account change has expired. Ask the current manager to start it again."
    : reason === "owner_changed"
    ? "The managing account changed after this request began. Nothing else was changed."
    : "This managing-account change is invalid. Nothing was changed.";
}

function invalidHostTransferResponse(message: string): Response {
  return new Response(message, {
    status: 400,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

function readDnsFailureIntent(
  url: URL,
): HostDnsChallengeVerificationFailureReason | null {
  const value = url.searchParams.get("dns_failure");
  return isHostDnsChallengeVerificationFailureReason(value) ? value : null;
}

function readDirectoryListingIntent(url: URL): boolean {
  return url.searchParams.get("publish") !== "0";
}

function readDetectedLookupIntent(url: URL): boolean {
  return url.searchParams.get("from") === "detected";
}

function readDirectoryListingSelection(
  form: FormData | null,
): boolean | undefined {
  if (!form?.has("directory_listing_setting")) return undefined;
  return form.get("directory_listing") === "1";
}

function ClaimTechnicalDetails({ host }: { host: AccountHost }) {
  return (
    <details class="list more">
      <summary class="cell">Technical Details</summary>
      <dl class="claim-facts">
        <ClaimFact label="Domain" value={breakAtDots(host.host)} />
        {host.serviceEndpoint && (
          <ClaimFact
            label="Server"
            value={breakAtDots(host.serviceEndpoint)}
          />
        )}
        <ClaimFact
          label="Accounts Seen"
          value={new Intl.NumberFormat("en").format(host.observedAccountCount)}
        />
        <ClaimFact
          label="Relay Activity"
          value={host.publicIntentStatus === "detected"
            ? "Looks like a public host"
            : "No sign of a public host"}
        />
      </dl>
    </details>
  );
}

function ClaimFact(
  { label, value }: { label: string; value: ComponentChildren },
) {
  return (
    <div class="cell">
      <dt class="cell-main">{label}</dt>
      <dd class="cell-value">{value}</dd>
    </div>
  );
}
