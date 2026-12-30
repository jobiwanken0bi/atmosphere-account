import type { ComponentChildren } from "preact";
import { define } from "../../../utils.ts";
import AtmosphereHandle from "../../../components/AtmosphereHandle.tsx";
import { breakAtDots } from "../../../components/break-at-dots.tsx";
import SkyScreen from "../../../components/SkyScreen.tsx";
import Switch from "../../../components/Switch.tsx";
import HostMark from "../../../components/hosts/HostMark.tsx";
import HostProfileSaveButton from "../../../islands/HostProfileSaveButton.tsx";
import HostManageSavedStatus from "../../../islands/HostManageSavedStatus.tsx";
import { bskyCdnAvatarUrl } from "../../../lib/avatar.ts";
import { buildAccountMenuProps } from "../../../lib/account-menu-props.ts";
import {
  proxyAppviewPageResponse,
  stagingHostDetail,
} from "../../../lib/appview-client.ts";
import {
  type AccountHost,
  type AccountHostClaim,
  type AccountHostClaimRecovery,
  getAccountHost,
  getAccountHostClaim,
  getPendingAccountHostClaimRecovery,
  type HostSignupStatus,
  isAccountHostPubliclyListable,
  normalizeAccountHostPublicServiceEndpoint,
  updateAccountHostDashboardSettings,
  updateAccountHostDirectoryListing,
  updateAccountHostProfileSettings,
  verifiedAccountHostOwnerDid,
} from "../../../lib/account-hosts.ts";
import { compiledAccountHostServiceEndpoint } from "../../../lib/account-host-endpoints.ts";
import { OAUTH_CANCELLATION_PARAM } from "../../../lib/oauth-cancellation.ts";
import { hostAccountSettingsUrl } from "../../../lib/host-account-routing.ts";
import { hostCatalogEntry } from "../../../lib/host-catalog.ts";
import {
  buildHostDashboardState,
  fetchHostDashboardManifest,
  hostDashboardCapabilityStatusLabel,
  type HostDashboardFetchResult,
  hostDashboardManifestUrl,
} from "../../../lib/host-dashboard.ts";
import {
  publishHostRecords,
  publishHostServiceRecord,
} from "../../../lib/host-records.ts";
import type { BlobRef } from "../../../lib/lexicons.ts";
import {
  getSessionForCapabilities,
  type SessionData,
} from "../../../lib/oauth.ts";
import {
  HOST_MANAGEMENT_CAPABILITIES,
  oauthReauthorizationUrl,
  oauthSigninUrl,
} from "../../../lib/oauth-action.ts";
import {
  getBskyProfile,
  isPdsScopeMissingError,
  PdsBlobUploadError,
  uploadBlob,
} from "../../../lib/pds.ts";
import {
  isPrivateNetworkUrl,
  readFormDataRequestWithLimit,
  rejectLargeRequest,
  RequestBodyTooLargeError,
} from "../../../lib/security.ts";
import { enforceDurableRateLimit } from "../../../lib/rate-limit.ts";
import {
  hasHostProfileResumeMarker,
  hostProfileResumePath,
  withoutHostProfileResumeMarker,
} from "../../../lib/host-profile-resume.ts";
import { isLocalDevHostClaim } from "../../../lib/host-claim-proof.ts";
import { createHostOwnerTransferIntent } from "../../../lib/host-owner-transfer-intent.ts";
import { oauthAddAccountHref } from "../oauth-entry.ts";

type ManageState =
  | "ready"
  | "not-claimed"
  | "not-owner"
  | "authority-unavailable"
  | "error";

type ManageSavedSection =
  | "directory"
  | "signup"
  | "profile"
  | "account"
  | "advanced";

const SIGNUP_STATUSES: Array<{ value: HostSignupStatus; label: string }> = [
  { value: "open", label: "Open to Everyone" },
  { value: "invite_required", label: "Invite Only" },
  { value: "closed", label: "Closed for Now" },
  { value: "unknown", label: "Not Sure Yet" },
];

const HOST_AVATAR_MAX_BYTES = 1_000_000;
const MAX_HOST_MANAGE_FORM_BYTES = HOST_AVATAR_MAX_BYTES + 64_000;
const HOST_AVATAR_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

type HostPublishResult =
  | {
    ok: true;
    avatarUrl?: string | null;
    serviceRecordUri?: string | null;
    serviceRecordCid?: string | null;
  }
  | { ok: false; message: string; reauthorization?: boolean };

interface ManageFormValues {
  displayName: string;
  description: string;
  dataLocation: string;
  homepageUrl: string;
  signupUrl: string;
  signupStatus: HostSignupStatus;
  profileHandle: string;
  bskyProfileVisible: boolean;
  serviceEndpoint: string;
  accountManagementUrl: string;
  manifestUrl: string;
  supportUrl: string;
}

/** What's wrong with an answer, shown under that row. */
type FieldErrors = Partial<Record<keyof ManageFormValues, string>>;

const FIELDS_NEED_FIXING = "Fix the rows marked in red, then save again.";

interface HostManagePageProps {
  host: AccountHost | null;
  claim: AccountHostClaim | null;
  state: ManageState;
  account: ReturnType<typeof buildAccountMenuProps>;
  values: ManageFormValues;
  validation: HostDashboardFetchResult | null;
  error: string | null;
  fieldErrors?: FieldErrors;
  notice?: string | null;
  recovery?: AccountHostClaimRecovery | null;
  savedSection?: ManageSavedSection | null;
  /** Staging showing a host from production. Nothing on the page can be saved,
   * because the claim isn't in staging's database. */
  copied?: boolean;
}

export const handler = define.handlers({
  async GET(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      (err) => appviewUnavailable("host manage page", err),
    );
    if (proxied) return proxied;

    const hostId = decodeURIComponent(ctx.params.host).toLowerCase();
    const [own, ownClaim, copy] = await Promise.all([
      getAccountHost(hostId).catch(() => null),
      getAccountHostClaim(hostId).catch(() => null),
      stagingHostDetail(hostId).catch(() => null),
    ]);
    const copied = !ownClaim && !!copy?.claim;
    const host = copied ? copy.host : own;
    const claim = copied ? copy.claim : ownClaim;
    const account = buildAccountMenuProps(ctx.state);
    if (!host) {
      return ctx.render(
        <HostManagePage
          host={null}
          claim={null}
          state="error"
          account={account}
          values={emptyValues()}
          validation={null}
          error="Host not found."
        />,
        { status: 404 },
      );
    }
    const calledOff = ctx.url.searchParams.has(OAUTH_CANCELLATION_PARAM)
      ? new Response(null, {
        status: 303,
        headers: { location: `/hosts/${encodeURIComponent(host.host)}` },
      })
      : null;
    if (!ctx.state.user) return calledOff ?? redirectToSignin(host, ctx.url);
    const recovery = await getPendingAccountHostClaimRecovery(host.host).catch(
      () => null,
    );
    const ownerDid = await verifiedAccountHostOwnerDid(host, claim).catch(() =>
      null
    );
    const state = manageStateForUser(claim, ownerDid, ctx.state.user.did);
    if (hasHostProfileResumeMarker(ctx.url) && state !== "ready") {
      return new Response(null, {
        status: 303,
        headers: { location: withoutHostProfileResumeMarker(ctx.url) },
      });
    }
    if (
      state === "ready" && !copied &&
      !isLocalDevHostClaim(host.host) &&
      !await getSessionForCapabilities(
        ctx.state.user.did,
        HOST_MANAGEMENT_CAPABILITIES,
        { quiet: true },
      )
    ) {
      return calledOff ?? redirectToAuthorization(
        host,
        ctx.url,
        HOST_MANAGEMENT_CAPABILITIES,
      );
    }
    return ctx.render(
      <HostManagePage
        host={host}
        claim={claim}
        state={state}
        account={account}
        values={valuesFromHost(host)}
        validation={null}
        recovery={recovery}
        error={manageStateError(state)}
        notice={ctx.url.searchParams.get("transferred") === "1"
          ? "This account manages the host now. You can remove the temporary DNS record, then check the details below."
          : ctx.url.searchParams.get("strengthened") === "1"
          ? "Your ownership is now proven with DNS. You can remove the temporary DNS record."
          : ctx.url.searchParams.get("claimed") === "1"
          ? ctx.url.searchParams.get("dns") === "1"
            ? "This host is yours. You can remove the temporary DNS record, then check the details below."
            : "This host is yours. Check the details below."
          : null}
        savedSection={manageSavedSection(ctx.url)}
        copied={copied}
      />,
      { status: state === "ready" ? 200 : 403 },
    );
  },

  async POST(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      (err) => appviewUnavailable("host manage update", err),
    );
    if (proxied) return proxied;

    const limited = await enforceDurableRateLimit(ctx.req, {
      scope: "host-management-update",
      capacity: 20,
      refillMs: 60_000,
    });
    if (limited) return limited;

    const large = rejectLargeRequest(ctx.req, MAX_HOST_MANAGE_FORM_BYTES);
    if (large) return large;

    const hostId = decodeURIComponent(ctx.params.host).toLowerCase();
    const host = await getAccountHost(hostId).catch(() => null);
    const account = buildAccountMenuProps(ctx.state);
    if (!host) {
      return ctx.render(
        <HostManagePage
          host={null}
          claim={null}
          state="error"
          account={account}
          values={emptyValues()}
          validation={null}
          error="Host not found."
        />,
        { status: 404 },
      );
    }
    if (!ctx.state.user) return redirectToSignin(host, ctx.url);

    const claim = await getAccountHostClaim(host.host).catch(() => null);
    const ownerDid = await verifiedAccountHostOwnerDid(host, claim).catch(() =>
      null
    );
    const state = manageStateForUser(claim, ownerDid, ctx.state.user.did);
    if (state !== "ready") {
      return ctx.render(
        <HostManagePage
          host={host}
          claim={claim}
          state={state}
          account={account}
          values={valuesFromHost(host)}
          validation={null}
          error={manageStateError(state)}
        />,
        { status: 403 },
      );
    }

    let form: FormData | null;
    try {
      form = await readFormDataRequestWithLimit(
        ctx.req,
        MAX_HOST_MANAGE_FORM_BYTES,
      );
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) {
        return new Response("request body too large", { status: 413 });
      }
      form = null;
    }
    const values = valuesFromForm(form, host);
    const action = textValue(form?.get("action"));
    const hostProfileJson = action === "save_profile" &&
      requestAcceptsJson(ctx.req);
    const requiredCapabilities = HOST_MANAGEMENT_CAPABILITIES;
    const session = await getSessionForCapabilities(
      ctx.state.user.did,
      requiredCapabilities,
      { quiet: true },
    );
    const localDevFixture = isLocalDevHostClaim(host.host);
    if (!session && !localDevFixture) {
      if (hostProfileJson) {
        return hostProfileReauthorizationResponse(
          host,
          ctx.url,
          requiredCapabilities,
        );
      }
      return redirectToAuthorization(host, ctx.url, requiredCapabilities);
    }
    if (!session && fileFromForm(form?.get("avatarUpload"))) {
      const message =
        "Local .test fixtures need a real OAuth-backed account before they can upload an avatar.";
      if (hostProfileJson) return hostProfileErrorResponse(422, message);
      return ctx.render(
        <HostManagePage
          host={host}
          claim={claim}
          state="ready"
          account={account}
          values={values}
          validation={null}
          error={message}
        />,
        { status: 422 },
      );
    }
    if (action === "start_owner_transfer") {
      if (localDevFixture) {
        return new Response(
          "Local .test fixtures cannot change manager because they cannot complete public DNS verification.",
          { status: 400, headers: { "cache-control": "no-store" } },
        );
      }
      if (!session) {
        return redirectToAuthorization(host, ctx.url, requiredCapabilities);
      }
      const transfer = await createHostOwnerTransferIntent({
        host: host.host,
        authenticatedOwnerDid: ctx.state.user.did,
      });
      if (!transfer.ok) {
        return ctx.render(
          <HostManagePage
            host={host}
            claim={claim}
            state="ready"
            account={account}
            values={valuesFromHost(host)}
            validation={null}
            error="We couldn’t start changing the managing account. Refresh the page and try again."
          />,
          { status: 409 },
        );
      }
      const next = managedHostTransferNextHref(host, transfer.value.token);
      return new Response(null, {
        status: 303,
        headers: {
          location: oauthAddAccountHref(
            managedHostTransferAuthorizationHref(host, next),
          ),
        },
      });
    }
    if (action === "save_listing") {
      const listed = form?.get("directory_listing") === "1";
      const updated = await updateAccountHostDirectoryListing(
        host.host,
        ctx.state.user.did,
        listed,
      );
      if (!updated) {
        return ctx.render(
          <HostManagePage
            host={host}
            claim={claim}
            state="ready"
            account={account}
            values={valuesFromHost(host)}
            validation={null}
            error="We couldn’t change whether this host is in the directory. Try again."
          />,
          { status: 409 },
        );
      }
      return new Response(null, {
        status: 303,
        headers: {
          location: managedHostSaveLocation(host, "directory"),
        },
      });
    }
    if (action === "save_profile" || action === "save_signup") {
      const publication = await publishManagedHostProfile(
        ctx.state.user,
        session,
        host,
        values,
        form,
      );
      if (!publication.ok) {
        if (publication.reauthorization) {
          if (hostProfileJson) {
            return hostProfileReauthorizationResponse(
              host,
              ctx.url,
              requiredCapabilities,
              true,
            );
          }
          return redirectToAuthorization(
            host,
            ctx.url,
            requiredCapabilities,
            true,
          );
        }
        if (hostProfileJson) {
          return hostProfileErrorResponse(422, publication.message);
        }
        return ctx.render(
          <HostManagePage
            host={host}
            claim={claim}
            state="ready"
            account={account}
            values={values}
            validation={null}
            error={publication.message}
          />,
          { status: 422 },
        );
      }
      const result = await updateAccountHostProfileSettings(host.host, {
        displayName: values.displayName,
        description: values.description,
        dataLocation: values.dataLocation,
        homepageUrl: values.homepageUrl,
        signupUrl: values.signupUrl,
        signupStatus: values.signupStatus,
        profileHandle: values.profileHandle,
        bskyProfileVisible: values.bskyProfileVisible,
        avatarUrl: publication.avatarUrl,
      }, ctx.state.user.did);
      if (result.ok) {
        if (publication.serviceRecordUri) {
          await updateAccountHostDashboardSettings(host.host, {
            serviceEndpoint: host.serviceEndpoint,
            accountManagementUrl: host.accountManagementUrl,
            dashboardUrl: host.dashboardUrl,
            capabilityManifestUrl: host.capabilityManifestUrl,
            capabilitiesJson: host.capabilitiesJson,
            supportUrl: host.supportUrl,
            serviceRecordUri: publication.serviceRecordUri,
            serviceRecordCid: publication.serviceRecordCid ?? null,
          }, ctx.state.user.did);
        }
        const redirectUrl = managedHostSaveLocation(
          result.host,
          action === "save_signup" ? "signup" : "profile",
        );
        return hostProfileJson
          ? hostProfileJsonResponse(200, { ok: true, redirectUrl })
          : new Response(null, {
            status: 303,
            headers: { location: redirectUrl },
          });
      }
      if (hostProfileJson) {
        return hostProfileErrorResponse(422, result.message);
      }
      const wrongField = PROFILE_FIELD_FOR_REASON[result.reason];
      return ctx.render(
        <HostManagePage
          host={host}
          claim={claim}
          state="ready"
          account={account}
          values={values}
          validation={null}
          error={wrongField ? FIELDS_NEED_FIXING : result.message}
          fieldErrors={wrongField ? { [wrongField]: result.message } : {}}
        />,
        { status: 422 },
      );
    }

    const settingsAction = action === "validate" ? "validate" : "save";
    const settingsSavedSection: ManageSavedSection = action === "save_advanced"
      ? "advanced"
      : "account";
    const fieldIssues: HostDashboardFetchResult["issues"] = [];
    const serviceEndpoint = normalizeServiceEndpointField(
      values.serviceEndpoint,
      fieldIssues,
    );
    const accountManagementUrl = values.accountManagementUrl
      ? normalizeUrlField(
        values.accountManagementUrl,
        "$.accountManagementUrl",
        fieldIssues,
      )
      : null;
    const manifestUrl = values.manifestUrl
      ? normalizeManifestField(values.manifestUrl, fieldIssues)
      : null;
    const supportUrl = normalizeUrlField(
      values.supportUrl,
      "$.supportUrl",
      fieldIssues,
    );

    if (fieldIssues.some((issue) => issue.severity === "error")) {
      return ctx.render(
        <HostManagePage
          host={host}
          claim={claim}
          state="ready"
          account={account}
          values={values}
          validation={null}
          error={FIELDS_NEED_FIXING}
          fieldErrors={Object.fromEntries(
            fieldIssues.map((issue) => [issue.path.slice(2), issue.message]),
          )}
        />,
        { status: 422 },
      );
    }

    const validation = manifestUrl
      ? await fetchHostDashboardManifest(manifestUrl, {
        expectedHost: host.host,
        timeoutMs: 5000,
      })
      : null;
    if (settingsAction === "save" && (!manifestUrl || validation?.ok)) {
      const publication = await publishManagedHostService(
        ctx.state.user,
        session,
        host,
        values,
        serviceEndpoint,
        accountManagementUrl,
        supportUrl,
      );
      if (!publication.ok) {
        if (publication.reauthorization) {
          return redirectToAuthorization(
            host,
            ctx.url,
            HOST_MANAGEMENT_CAPABILITIES,
            true,
          );
        }
        return ctx.render(
          <HostManagePage
            host={host}
            claim={claim}
            state="ready"
            account={account}
            values={values}
            validation={validation}
            error={publication.message}
          />,
          { status: 422 },
        );
      }
      const updated = await updateAccountHostDashboardSettings(host.host, {
        serviceEndpoint,
        accountManagementUrl,
        dashboardUrl: accountManagementUrl,
        capabilityManifestUrl: validation?.url ?? null,
        capabilitiesJson: JSON.stringify(
          validation?.manifest?.capabilities ?? {},
        ),
        supportUrl: validation?.manifest?.supportUrl ?? supportUrl,
        serviceRecordUri: publication.serviceRecordUri ?? null,
        serviceRecordCid: publication.serviceRecordCid ?? null,
      }, ctx.state.user.did);
      if (!updated) {
        return ctx.render(
          <HostManagePage
            host={host}
            claim={claim}
            state="ready"
            account={account}
            values={values}
            validation={validation}
            error="We couldn’t save that. Refresh the page and try again."
          />,
          { status: 409 },
        );
      }
      return new Response(null, {
        status: 303,
        headers: {
          location: managedHostSaveLocation(host, settingsSavedSection),
        },
      });
    }

    return ctx.render(
      <HostManagePage
        host={host}
        claim={claim}
        state="ready"
        account={account}
        values={values}
        validation={validation}
        error={validation?.ok
          ? null
          : !validation
          ? "Add the address of your capability file, then check it again."
          : settingsAction === "save"
          ? "Nothing was saved, because your capability file has problems."
          : "Your capability file has problems."}
        notice={validation?.ok
          ? "Your capability file passed. Press Save Advanced to use it."
          : null}
      />,
      { status: validation?.ok ?? true ? 200 : 422 },
    );
  },
});

function appviewUnavailable(scope: string, err: unknown): Response {
  console.error(`[appview] ${scope} proxy failed:`, err);
  return new Response("Host management is temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}

const PROFILE_FIELD_FOR_REASON: Record<
  string,
  keyof ManageFormValues | undefined
> = {
  invalid_display_name: "displayName",
  invalid_homepage_url: "homepageUrl",
  invalid_signup_url: "signupUrl",
  invalid_profile_handle: "profileHandle",
};

async function publishManagedHostProfile(
  user: { did: string; handle: string },
  session: SessionData | null,
  host: AccountHost,
  values: ManageFormValues,
  form: FormData | null,
): Promise<HostPublishResult> {
  const avatarFile = fileFromForm(form?.get("avatarUpload"));
  if (!session) return { ok: true };
  const bsky = await getBskyProfile(session.pdsUrl, user.did).catch(() => null);
  let avatar: BlobRef | undefined = bsky?.avatar ?? undefined;
  let avatarUrl: string | undefined;

  if (avatarFile) {
    const upload = await uploadHostAvatar(
      user.did,
      session.pdsUrl,
      avatarFile,
    );
    if (!upload.ok) return upload;
    avatar = upload.avatar;
    avatarUrl = upload.avatarUrl;
  } else if (!host.avatarUrl && avatar?.ref?.$link) {
    avatarUrl = bskyCdnAvatarUrl(user.did, avatar.ref.$link);
  }

  try {
    const serviceEndpoint = managedHostServiceEndpoint(host);
    const records = await publishHostRecords(user, session.pdsUrl, {
      host: host.host,
      displayName: values.displayName,
      description: values.description,
      dataLocation: values.dataLocation,
      homepageUrl: values.homepageUrl,
      signupUrl: values.signupUrl,
      serviceEndpoint,
      accountManagementUrl: host.accountManagementUrl,
      supportUrl: host.supportUrl,
      signupStatus: values.signupStatus,
      avatar,
      createdAt: isoFromMs(host.createdAt),
      updatedAt: new Date().toISOString(),
    });
    return {
      ok: true,
      avatarUrl,
      serviceRecordUri: records.service.uri,
      serviceRecordCid: records.service.cid,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message:
        `We couldn’t publish this host’s details. Try again, and login again if it keeps happening. (${message})`,
      reauthorization: isHostAuthorizationError(err),
    };
  }
}

async function publishManagedHostService(
  user: { did: string; handle: string },
  session: SessionData | null,
  host: AccountHost,
  values: ManageFormValues,
  serviceEndpoint: string | null,
  accountManagementUrl: string | null,
  supportUrl: string | null,
): Promise<HostPublishResult> {
  if (!session) return { ok: true };
  try {
    const endpoint = serviceEndpoint || managedHostServiceEndpoint(host);
    const service = await publishHostServiceRecord(user, session.pdsUrl, {
      host: host.host,
      displayName: host.displayName,
      description: host.description,
      dataLocation: host.dataLocation ?? "",
      homepageUrl: host.homepageUrl,
      signupUrl: values.signupUrl,
      serviceEndpoint: endpoint,
      accountManagementUrl,
      supportUrl,
      signupStatus: values.signupStatus,
      createdAt: isoFromMs(host.createdAt),
      updatedAt: new Date().toISOString(),
    });
    return {
      ok: true,
      serviceRecordUri: service.uri,
      serviceRecordCid: service.cid,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message:
        `We couldn’t publish this host’s links. Try again, and login again if it keeps happening. (${message})`,
      reauthorization: isHostAuthorizationError(err),
    };
  }
}

async function uploadHostAvatar(
  did: string,
  pdsUrl: string,
  file: File,
): Promise<
  | { ok: true; avatar: BlobRef; avatarUrl: string }
  | { ok: false; message: string; reauthorization?: boolean }
> {
  if (!HOST_AVATAR_MIME_TYPES.has(file.type)) {
    return {
      ok: false,
      message: "That picture won’t work. Choose a PNG, JPEG or WebP.",
    };
  }
  if (file.size > HOST_AVATAR_MAX_BYTES) {
    return {
      ok: false,
      message: "That picture is too big. Choose one under 1 MB.",
    };
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const avatar = await uploadBlob(did, pdsUrl, bytes, file.type);
    return {
      ok: true,
      avatar,
      avatarUrl: `/api/atproto/blob?did=${encodeURIComponent(did)}&cid=${
        encodeURIComponent(avatar.ref.$link)
      }`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `We couldn’t upload your picture. Try again. (${message})`,
      reauthorization: isHostAuthorizationError(err),
    };
  }
}

function isHostAuthorizationError(value: unknown): boolean {
  if (isPdsScopeMissingError(value)) return true;
  if (value instanceof PdsBlobUploadError && value.status === 403) return true;
  return value instanceof Error &&
    /(?:ScopeMissingError|failed: HTTP 403)/i.test(value.message);
}

function fileFromForm(
  value: FormDataEntryValue | null | undefined,
): File | null {
  return value instanceof File && value.size > 0 ? value : null;
}

function isoFromMs(value: number): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? new Date().toISOString()
    : date.toISOString();
}

function formatRecoveryTime(value: number): string {
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

function HostManagePage(props: HostManagePageProps) {
  const { host, claim, state, account, error } = props;
  const publicHostPageIsReady = !!host && isAccountHostPubliclyListable(host);
  const publicHref = host ? `/hosts/${encodeURIComponent(host.host)}` : "";
  return (
    <SkyScreen
      account={account}
      active="hosts"
      back={{ href: "/account", text: "Manage" }}
      wide
    >
      {host
        ? (
          <div class="screen-body">
            <HostHeading
              host={host}
              managedBy={state === "ready"
                ? claim?.claimantHandle ?? null
                : null}
              publicHref={publicHostPageIsReady ? publicHref : null}
            />
            {state === "ready"
              ? props.copied
                ? (
                  <>
                    <p class="notice manage-notice" role="status">
                      <span>
                        This is staging, so you’re looking at a copy. Nothing
                        here can be saved.{" "}
                        <a
                          href={`https://atmosphereaccount.com${publicHref}/manage`}
                        >
                          Make Changes on the Live Site
                        </a>
                      </span>
                    </p>
                    <fieldset class="manage-copy" disabled>
                      <legend class="sr-only">
                        Settings, for viewing only
                      </legend>
                      <ManageSettings {...props} host={host} />
                    </fieldset>
                  </>
                )
                : <ManageSettings {...props} host={host} />
              : (
                <ManageUnavailable
                  host={host}
                  claim={claim}
                  state={state}
                  error={error}
                />
              )}
          </div>
        )
        : (
          <div class="screen-body">
            <div class="screen-hero">
              <h1>We don’t know this host.</h1>
              <p>
                Check the address, or look through the hosts we do know.
              </p>
            </div>
            <a class="gel gel-block" href="/hosts">Show All Hosts</a>
          </div>
        )}
    </SkyScreen>
  );
}

/** Which host this is, laid out like its public page. */
function HostHeading(
  { host, managedBy, publicHref }: {
    host: AccountHost;
    managedBy: string | null;
    publicHref: string | null;
  },
) {
  return (
    <header class="product">
      <HostMark host={host} size="6.2rem" />
      <div class="product-identity">
        <h1>
          {host.displayName === host.host
            ? breakAtDots(host.host)
            : host.displayName}
        </h1>
        {host.displayName !== host.host && (
          <p class="product-domain">{breakAtDots(host.host)}</p>
        )}
        {managedBy && (
          <p class="product-count">
            Managed by you, <AtmosphereHandle handle={managedBy} wraps />
          </p>
        )}
      </div>
      {publicHref && (
        <div class="product-actions">
          <a class="gel gel-silver" href={publicHref}>View Public Page</a>
        </div>
      )}
    </header>
  );
}

/** Why there's nothing to change here, and what to do about it. */
function ManageUnavailable(
  { host, claim, state, error }: {
    host: AccountHost;
    claim: AccountHostClaim | null;
    state: ManageState;
    error: string | null;
  },
) {
  return (
    <>
      {error && (state === "authority-unavailable"
        ? <p class="notice notice-bad manage-notice" role="alert">{error}</p>
        : <p class="notice manage-notice" role="status">{error}</p>)}
      {state === "not-owner" && claim && (
        <div class="list">
          <div class="cell">
            <span class="cell-main">Managed By</span>
            <span class="cell-value">@{claim.claimantHandle}</span>
          </div>
        </div>
      )}
      {state === "not-claimed" && (
        <a
          class="gel gel-block"
          href={`/hosts/${encodeURIComponent(host.host)}/claim`}
        >
          Claim This Host
        </a>
      )}
      {state === "not-owner" && (
        <a
          class="gel gel-block"
          href={managedHostAddAccountHref(
            host,
            `/hosts/${encodeURIComponent(host.host)}/manage`,
          )}
        >
          Use Another Account
        </a>
      )}
    </>
  );
}

function ManageSettings(
  {
    host,
    claim,
    account,
    values,
    validation,
    error,
    fieldErrors = {},
    notice,
    recovery,
    savedSection,
  }: HostManagePageProps & { host: AccountHost },
) {
  const activeDid = account.user?.did ?? "";
  const dashboard = buildHostDashboardState({
    host: {
      ...host,
      serviceEndpoint: managedHostServiceEndpoint(host) || null,
    },
  });
  const accountRouteUrl = hostAccountSettingsUrl(host);
  const dnsUpgradeHref = `/hosts/${
    encodeURIComponent(host.host)
  }/claim?${new URLSearchParams({
    publish: host.operatorListingOptIn === false ? "0" : "1",
  })}`;
  const ownershipProof = claim?.method === "dns_txt"
    ? "DNS record"
    : claim?.method === "pds_contact_email"
    ? "Contact email"
    : claim?.method === "atproto_handle"
    ? "Handle"
    : null;
  const pendingRecovery = claim?.method === "pds_contact_email" &&
      recovery?.status === "pending" &&
      recovery.currentOwnerDid === activeDid
    ? recovery
    : null;
  const foundSignup = values.signupUrl ? null : foundSignupUrl(host);

  return (
    <>
      {notice && (
        <p class="notice notice-good manage-notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p class="notice notice-bad manage-notice" role="alert">
          <span>
            {error}
            {validation && (
              <>
                {" "}
                <a href="#advanced-settings">See What to Fix</a>
              </>
            )}
          </span>
        </p>
      )}
      {pendingRecovery && (
        <section
          id="host-recovery"
          class="notice notice-bad manage-notice manage-recovery"
          aria-labelledby="host-recovery-title"
        >
          <h2 id="host-recovery-title">DNS Recovery in Progress</h2>
          <p>
            @{pendingRecovery.requesterHandle} proved they control the DNS for
            {" "}
            {host.host}. DNS is authoritative, so after a 48-hour review they
            can finish with a fresh DNS record and take over. The earliest is
            {" "}
            <strong>{formatRecoveryTime(pendingRecovery.eligibleAt)}</strong>.
            You stay in charge until they do.
          </p>
          <p>
            To keep this host, verify DNS yourself. That cancels the pending
            recovery. If you didn’t expect this, check who can change your DNS,
            or write to{" "}
            <a href="mailto:contact@atmosphereaccount.com">
              contact@atmosphereaccount.com
            </a>.
          </p>
          <a class="gel gel-block" href={dnsUpgradeHref}>
            Strengthen Ownership with DNS
          </a>
        </section>
      )}

      <div id="public-presence">
        <form
          id="public-profile"
          class="manage-group"
          method="POST"
          encType="multipart/form-data"
          aria-labelledby="public-profile-title"
        >
          <h2 class="list-title" id="public-profile-title">Public Details</h2>
          <input type="hidden" name="bskyProfileVisible" value="0" />
          <div class="list">
            <Field
              name="displayName"
              label="Name"
              value={values.displayName}
              error={fieldErrors.displayName}
              maxLength={80}
              required
            />
            <div class="cell cell-drop manage-picture">
              <label for="host-avatarUpload">Picture</label>
              <div>
                <HostMark host={host} size="2.6rem" small />
                <input
                  id="host-avatarUpload"
                  type="file"
                  name="avatarUpload"
                  accept="image/png,image/jpeg,image/webp"
                  aria-describedby="public-profile-note"
                />
              </div>
            </div>
            <div class="cell cell-stack">
              <label for="host-description">Description</label>
              <textarea
                id="host-description"
                name="description"
                rows={4}
                maxLength={600}
                placeholder="Who this host is for, in a sentence or two…"
              >
                {values.description}
              </textarea>
            </div>
            <Field
              name="homepageUrl"
              label="Website"
              type="url"
              value={values.homepageUrl}
              error={fieldErrors.homepageUrl}
              placeholder="https://example.com"
            />
            <Field
              name="dataLocation"
              label="Data Location"
              value={values.dataLocation}
              placeholder="For example, Europe"
              maxLength={120}
            />
            <Field
              name="profileHandle"
              label="Handle"
              value={values.profileHandle}
              error={fieldErrors.profileHandle}
              placeholder="example.com"
              autoComplete="off"
              spellcheck={false}
            />
            <label class="cell">
              <span class="cell-main">
                Show Bluesky Profile
                <small>Adds a Bluesky link to your public page.</small>
              </span>
              <input
                type="checkbox"
                name="bskyProfileVisible"
                value="1"
                checked={values.bskyProfileVisible}
              />
              <Switch />
            </label>
          </div>
          <div class="manage-save">
            <p class="list-note" id="public-profile-note">
              Pictures can be PNG, JPEG or WebP, up to 1&nbsp;MB. Data location
              is where you keep people’s accounts, if you’d like to say.
            </p>
            <HostProfileSaveButton
              did={activeDid}
              host={host.host}
              targetName={host.displayName}
              currentHandle={account.user?.handle ?? ""}
              initialSaved={savedSection === "profile"}
              rememberedAccounts={account.rememberedAccounts}
            />
          </div>
        </form>

        <form
          id="directory-visibility"
          class="manage-group"
          method="POST"
          data-submit-once="true"
          aria-labelledby="directory-title"
        >
          <h2 class="list-title" id="directory-title">Directory</h2>
          <div class="list">
            <label class="cell">
              <span class="cell-main">Show This Host</span>
              <input
                type="checkbox"
                name="directory_listing"
                value="1"
                checked={host.operatorListingOptIn !== false}
                aria-describedby="directory-note"
              />
              <Switch />
            </label>
          </div>
          <div class="manage-save">
            <p class="list-note" id="directory-note">
              When this is off, people can’t find your host in the directory or
              open its page. You can turn it back on at any time.
            </p>
            <SaveButton
              action="save_listing"
              label="Save Directory"
              pending="Saving visibility…"
              saved={savedSection === "directory"}
            />
          </div>
        </form>
      </div>

      <div id="account-journeys">
        <form
          id="signup"
          class="manage-group"
          method="POST"
          data-submit-once="true"
          aria-labelledby="signup-title"
        >
          <h2 class="list-title" id="signup-title">Signing Up</h2>
          <div class="list" role="radiogroup" aria-label="Who can join">
            {SIGNUP_STATUSES.map((status) => (
              <label class="cell" key={status.value}>
                <span class="cell-main">{status.label}</span>
                <input
                  type="radio"
                  name="signupStatus"
                  value={status.value}
                  checked={values.signupStatus === status.value}
                />
              </label>
            ))}
          </div>
          <div class="list">
            <Field
              name="signupUrl"
              label="Sign-Up Page"
              type="url"
              value={values.signupUrl || foundSignup || ""}
              error={fieldErrors.signupUrl}
              note={foundSignup
                ? "We found this on your site. It isn’t used until you save it."
                : undefined}
              placeholder="https://example.com/signup"
            />
          </div>
          <div class="manage-save">
            <p class="list-note">
              People create their account on your site. We just send them to
              this page, when your host is open or invite only.
            </p>
            <SaveButton
              action="save_signup"
              label="Save Sign-Up"
              pending="Saving sign-up…"
              saved={savedSection === "signup"}
            />
          </div>
        </form>

        <form
          id="account-links"
          class="manage-group"
          method="POST"
          data-submit-once="true"
          aria-labelledby="account-links-title"
        >
          <h2 class="list-title" id="account-links-title">Account Links</h2>
          <div class="list">
            <Field
              name="account_management_url"
              label="Account Page"
              type="url"
              value={values.accountManagementUrl}
              error={fieldErrors.accountManagementUrl}
              placeholder={`https://${host.host}/account`}
            />
            <Field
              name="support_url"
              label="Help Page"
              type="url"
              value={values.supportUrl}
              error={fieldErrors.supportUrl}
              placeholder="https://example.com/help"
            />
          </div>
          <div class="manage-save">
            <p class="list-note">
              {accountRouteUrl
                ? (
                  <>
                    People manage their accounts at{" "}
                    <a
                      href={accountRouteUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      {accountRouteUrl}
                    </a>. Your host’s page links there.
                  </>
                )
                : "Your account page is where people change their password and other settings. Passwords always stay with you."}
            </p>
            <SaveButton
              action="save_account"
              label="Save Links"
              pending="Saving account links…"
              saved={savedSection === "account"}
            />
          </div>
        </form>
      </div>

      <section
        id="ownership"
        class="manage-group"
        aria-labelledby="ownership-title"
      >
        <h2 class="list-title" id="ownership-title">Ownership</h2>
        <div class="list" id="managing-account">
          <div class="cell">
            <span class="cell-main">Managed By</span>
            <span class="cell-value">@{claim?.claimantHandle}</span>
          </div>
          {ownershipProof && (
            <div class="cell">
              <span class="cell-main">Proven With</span>
              <span class="cell-value">{ownershipProof}</span>
            </div>
          )}
          {pendingRecovery && (
            <a class="cell cell-go" href="#host-recovery">
              <span class="cell-main">DNS Recovery</span>
              <span class="cell-value">Pending</span>
            </a>
          )}
          {claim?.method === "pds_contact_email" && (
            <a class="cell cell-go" href={dnsUpgradeHref}>
              <span class="cell-main">
                Strengthen Ownership with DNS
                <small>A DNS record is stronger proof than an email.</small>
              </span>
            </a>
          )}
        </div>
        {isLocalDevHostClaim(host.host)
          ? (
            <p class="list-note">
              This is a local test host, so its managing account can’t be
              changed.
            </p>
          )
          : (
            <form method="POST" class="manage-transfer" data-submit-once="true">
              <input
                type="hidden"
                name="action"
                value="start_owner_transfer"
              />
              <button
                type="submit"
                class="gel gel-red gel-block"
                data-pending-label="Preparing account change…"
                aria-describedby="transfer-note"
              >
                <span data-submit-once-label>Change Managing Account</span>
              </button>
              <p class="list-note" id="transfer-note">
                Choose the new account, then prove you control the domain with
                DNS. This account stays in charge until that’s done.
              </p>
            </form>
          )}
      </section>

      <details
        id="advanced-settings"
        class="list more"
        open={Boolean(
          validation || fieldErrors.serviceEndpoint || fieldErrors.manifestUrl,
        ) || savedSection === "advanced"}
      >
        <summary class="cell">Advanced</summary>
        <div class="more-body">
          <form
            method="POST"
            data-submit-once="true"
            aria-label="Advanced settings"
          >
            <Field
              name="service_endpoint"
              label="Server"
              type="url"
              value={values.serviceEndpoint}
              error={fieldErrors.serviceEndpoint}
              note="The address of your PDS."
              placeholder="https://pds.example.com"
              required
            />
            <Field
              name="manifest_url"
              label="Capability File"
              type="url"
              value={values.manifestUrl}
              error={fieldErrors.manifestUrl}
              note="Optional. A public file that lists what your host can do. It doesn’t change how people sign in."
              placeholder={`https://${host.host}/.well-known/atmosphere-host-dashboard.json`}
            />
            <div class="cell manage-actions">
              <button
                class="gel gel-silver"
                type="submit"
                name="action"
                value="validate"
                data-pending-label="Checking file…"
              >
                <span data-submit-once-label>Check File</span>
              </button>
              <SaveButton
                action="save_advanced"
                label="Save Advanced"
                pending="Saving advanced settings…"
                saved={savedSection === "advanced"}
              />
            </div>
          </form>
          {validation && <FileCheck validation={validation} />}
          {dashboard && (
            <>
              <h3 class="cell manage-heading">What This Host Says It Can Do</h3>
              <dl>
                {dashboard.capabilities.map((capability) => (
                  <div class="cell" key={capability.key}>
                    <dt class="cell-main">{capability.label}</dt>
                    <dd class="cell-value">
                      {hostDashboardCapabilityStatusLabel(capability.state)}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
      </details>
    </>
  );
}

/** One row you can type in, with a note or what's wrong underneath. */
function Field(
  { name, label, error, note, ...input }: {
    name: string;
    label: string;
    value: string;
    error?: string;
    note?: ComponentChildren;
    type?: "text" | "url";
    placeholder?: string;
    maxLength?: number;
    required?: boolean;
    autoComplete?: string;
    spellcheck?: boolean;
  },
) {
  const id = `host-${name}`;
  return (
    <div
      class={`cell cell-drop manage-field${error ? " cell-wrong" : ""}`}
    >
      <label for={id}>{label}</label>
      <div class="manage-answer">
        <input
          type="text"
          {...input}
          id={id}
          name={name}
          // The first wrong answer gets the cursor.
          autofocus={Boolean(error)}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error || note ? `${id}-note` : undefined}
        />
        {(error || note) && (
          <p class={error ? "cell-error" : "cell-note"} id={`${id}-note`}>
            {error ?? note}
          </p>
        )}
      </div>
    </div>
  );
}

function SaveButton(
  { action, label, pending, saved }: {
    action: string;
    label: string;
    pending: string;
    saved: boolean;
  },
) {
  return (
    <>
      <HostManageSavedStatus saved={saved} />
      <button
        class="gel"
        type="submit"
        name="action"
        value={action}
        data-pending-label={pending}
      >
        <span data-submit-once-label>{label}</span>
      </button>
    </>
  );
}

/** What we found in the capability file. */
function FileCheck({ validation }: { validation: HostDashboardFetchResult }) {
  const supported = Object.values(validation.manifest?.capabilities ?? {})
    .filter((capability) => capability?.state === "supported").length;
  return (
    <div class="cell">
      <div class="cell-main">
        {validation.ok ? "File Passed" : "File Needs Changes"}
        <small>{validation.url}</small>
        {validation.ok && (
          <small>
            {supported === 1
              ? "1 thing is marked as supported."
              : `${supported} things are marked as supported.`}
          </small>
        )}
        {validation.issues.length > 0 && (
          <ul class="manage-issues">
            {validation.issues.map((issue) => (
              <li
                key={`${issue.path}:${issue.message}`}
                data-severity={issue.severity}
              >
                <strong>
                  {issue.severity === "error" ? "Fix" : "Warning"}
                </strong>{" "}
                {issue.message} <code>{issue.path}</code>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function manageStateForUser(
  claim: AccountHostClaim | null,
  verifiedOwnerDid: string | null,
  did: string,
): ManageState {
  if (!claim) return "not-claimed";
  if (!verifiedOwnerDid) return "authority-unavailable";
  return verifiedOwnerDid === did ? "ready" : "not-owner";
}

function manageStateError(state: ManageState): string | null {
  if (state === "not-claimed") {
    return "Nobody has claimed this host yet. If you run it, claim it to change its details.";
  }
  if (state === "authority-unavailable") {
    return "We couldn’t check who manages this host, so its details can’t be changed right now. Nothing is lost. Try again later.";
  }
  if (state === "not-owner") {
    return "A different account manages this host. Switch to that account to change its details.";
  }
  return null;
}

function redirectToSignin(host: AccountHost, url: URL): Response {
  return redirectToAuthorization(host, url, HOST_MANAGEMENT_CAPABILITIES);
}

function redirectToAuthorization(
  host: AccountHost,
  url: URL,
  capabilities: readonly ("host" | "media")[],
  force = false,
): Response {
  const next = `${url.pathname}${url.search}`;
  return new Response(null, {
    status: 303,
    headers: {
      location: managedHostAuthorizationHref(host, next, capabilities, force),
    },
  });
}

function hostProfileReauthorizationResponse(
  host: AccountHost,
  url: URL,
  capabilities: readonly ("host" | "media")[],
  force = false,
): Response {
  return hostProfileJsonResponse(403, {
    error: "reauth_required",
    reauthUrl: managedHostAuthorizationHref(
      host,
      hostProfileResumePath(url),
      capabilities,
      force,
    ),
  });
}

function hostProfileErrorResponse(status: number, detail: string): Response {
  return hostProfileJsonResponse(status, {
    error: "host_profile_save_failed",
    detail,
  });
}

function hostProfileJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "cache-control": "no-store",
      "content-type": "application/json; charset=utf-8",
    },
  });
}

function requestAcceptsJson(request: Request): boolean {
  return request.headers.get("accept")?.includes("application/json") ?? false;
}

export function managedHostAuthorizationHref(
  host: Pick<AccountHost, "displayName">,
  next: string,
  capabilities: readonly ("host" | "media")[] = HOST_MANAGEMENT_CAPABILITIES,
  force = false,
): string {
  const buildUrl = force ? oauthReauthorizationUrl : oauthSigninUrl;
  return buildUrl({
    next,
    action: "host_manage",
    capabilities,
    name: host.displayName,
  });
}

export function managedHostAddAccountHref(
  host: Pick<AccountHost, "displayName">,
  next: string,
): string {
  return oauthAddAccountHref(managedHostAuthorizationHref(host, next));
}

export function managedHostTransferNextHref(
  host: Pick<AccountHost, "host" | "operatorListingOptIn">,
  transferToken: string,
): string {
  return `/hosts/${encodeURIComponent(host.host)}/claim?${new URLSearchParams({
    transfer_intent: transferToken,
    publish: host.operatorListingOptIn === false ? "0" : "1",
  })}`;
}

export function managedHostTransferAuthorizationHref(
  host: Pick<AccountHost, "displayName">,
  next: string,
): string {
  return oauthSigninUrl({
    next,
    action: "host_transfer",
    capabilities: HOST_MANAGEMENT_CAPABILITIES,
    name: host.displayName,
  });
}

export function managedHostSaveLocation(
  host: Pick<AccountHost, "host">,
  section: ManageSavedSection,
): string {
  return `/hosts/${encodeURIComponent(host.host)}/manage?${new URLSearchParams({
    saved: section,
  })}#${manageSectionAnchor(section)}`;
}

function manageSavedSection(url: URL): ManageSavedSection | null {
  const saved = url.searchParams.get("saved");
  if (
    saved === "directory" || saved === "signup" || saved === "profile" ||
    saved === "account" || saved === "advanced"
  ) return saved;
  // Preserve the short-lived URL emitted by the previous directory form.
  return url.searchParams.get("listing") === "saved" ? "directory" : null;
}

function manageSectionAnchor(section: ManageSavedSection): string {
  if (section === "directory") return "directory-visibility";
  if (section === "signup") return "signup";
  if (section === "profile") return "public-profile";
  if (section === "account") return "account-links";
  return "advanced-settings";
}

/**
 * A sign-up page we found ourselves, for a host that hasn't saved one. It only
 * fills in the box on the page. It stays out of `valuesFromHost`, because those
 * values also stand in for rows a form didn't send, so saving the host's name
 * would have saved and published our guess along with it.
 */
export function foundSignupUrl(
  host: Pick<AccountHost, "host" | "signupUrl">,
): string | null {
  return host.signupUrl ? null : hostCatalogEntry(host.host)?.signupUrl ?? null;
}

function valuesFromHost(host: AccountHost): ManageFormValues {
  const savedAccountPageUrl = host.accountManagementUrl ??
    host.dashboardUrl ??
    "";
  return {
    displayName: host.displayName,
    description: host.description,
    dataLocation: host.dataLocation ?? "",
    homepageUrl: host.homepageUrl ?? "",
    signupUrl: host.signupUrl ?? "",
    signupStatus: host.signupStatus,
    profileHandle: host.profileHandle ?? "",
    bskyProfileVisible: host.bskyProfileVisible,
    serviceEndpoint: managedHostServiceEndpoint(host),
    accountManagementUrl: savedAccountPageUrl,
    manifestUrl: host.capabilityManifestUrl ?? "",
    supportUrl: host.supportUrl ?? "",
  };
}

/**
 * The repository that stores a host listing belongs to its managing account,
 * but that account's own PDS is not necessarily the PDS described by the
 * listing. Prefer the endpoint captured during host discovery, then a compiled
 * umbrella-host binding, and finally the discovered host domain itself.
 */
export function managedHostServiceEndpoint(
  host: Pick<AccountHost, "host" | "serviceEndpoint">,
): string {
  return normalizeAccountHostPublicServiceEndpoint(host.serviceEndpoint) ??
    normalizeAccountHostPublicServiceEndpoint(
      compiledAccountHostServiceEndpoint(host.host),
    ) ??
    normalizeAccountHostPublicServiceEndpoint(`https://${host.host}`) ?? "";
}

export function valuesFromForm(
  form: FormData | null,
  host: AccountHost,
): ManageFormValues {
  if (!form) return valuesFromHost(host);
  const fallback = valuesFromHost(host);
  return {
    displayName: textValue(form.get("displayName")) || fallback.displayName,
    description: form.has("description")
      ? textValue(form.get("description"))
      : fallback.description,
    dataLocation: form.has("dataLocation")
      ? textValue(form.get("dataLocation"))
      : fallback.dataLocation,
    homepageUrl: form.has("homepageUrl")
      ? textValue(form.get("homepageUrl"))
      : fallback.homepageUrl,
    signupUrl: form.has("signupUrl")
      ? textValue(form.get("signupUrl"))
      : fallback.signupUrl,
    signupStatus: form.has("signupStatus")
      ? readSignupStatus(form.get("signupStatus"))
      : fallback.signupStatus,
    profileHandle: form.has("profileHandle")
      ? textValue(form.get("profileHandle"))
      : fallback.profileHandle,
    bskyProfileVisible: form.has("bskyProfileVisible")
      ? formHasValue(form, "bskyProfileVisible", "1")
      : fallback.bskyProfileVisible,
    serviceEndpoint: textValue(form.get("service_endpoint")) ||
      fallback.serviceEndpoint,
    accountManagementUrl: form.has("account_management_url")
      ? textValue(form.get("account_management_url"))
      : fallback.accountManagementUrl,
    manifestUrl: textValue(form.get("manifest_url")) || fallback.manifestUrl,
    supportUrl: textValue(form.get("support_url")) || fallback.supportUrl,
  };
}

function emptyValues(): ManageFormValues {
  return {
    displayName: "",
    description: "",
    dataLocation: "",
    homepageUrl: "",
    signupUrl: "",
    signupStatus: "unknown",
    profileHandle: "",
    bskyProfileVisible: true,
    serviceEndpoint: "",
    accountManagementUrl: "",
    manifestUrl: "",
    supportUrl: "",
  };
}

function textValue(value: FormDataEntryValue | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function readSignupStatus(
  value: FormDataEntryValue | null | undefined,
): HostSignupStatus {
  return value === "open" || value === "invite_required" ||
      value === "closed" || value === "unknown"
    ? value
    : "unknown";
}

function formHasValue(
  form: FormData | null,
  name: string,
  value: string,
): boolean {
  return form?.getAll(name).some((entry) => entry === value) ?? false;
}

function normalizeManifestField(
  value: string,
  issues: HostDashboardFetchResult["issues"],
): string | null {
  const manifestUrl = hostDashboardManifestUrl(value);
  if (!manifestUrl) {
    issues.push({
      severity: "error",
      path: "$.manifestUrl",
      message: "Use a public address that starts with https://.",
    });
    return null;
  }
  if (isPrivateNetworkUrl(manifestUrl, { allowHttp: true })) {
    issues.push({
      severity: "error",
      path: "$.manifestUrl",
      message: "Use a public address. This one is on a private network.",
    });
    return null;
  }
  return manifestUrl;
}

function normalizeServiceEndpointField(
  value: string,
  issues: HostDashboardFetchResult["issues"],
): string | null {
  if (!value) {
    issues.push({
      severity: "error",
      path: "$.serviceEndpoint",
      message: "Add your server’s address.",
    });
    return null;
  }
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username || url.password ||
      isPrivateNetworkUrl(url.toString(), { allowHttp: true })
    ) {
      throw new Error("invalid public URL");
    }
    url.pathname = url.pathname.replace(/\/+$/, "");
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    issues.push({
      severity: "error",
      path: "$.serviceEndpoint",
      message: "Use a public address that starts with https://.",
    });
    return null;
  }
}

function normalizeUrlField(
  value: string,
  path: string,
  issues: HostDashboardFetchResult["issues"],
): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.username || url.password ||
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      isPrivateNetworkUrl(url.toString(), { allowHttp: true })
    ) {
      throw new Error("invalid public URL");
    }
    url.hash = "";
    return url.toString();
  } catch {
    issues.push({
      severity: "error",
      path,
      message: "Use a public address that starts with https://.",
    });
    return null;
  }
}
