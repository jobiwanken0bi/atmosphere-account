import {
  type AccountHost,
  type AccountHostClaim,
  type AccountHostDirectoryOptions,
  type AccountHostDirectoryResult,
  DEFAULT_ACCOUNT_HOST_SORT,
  getAccountHost,
  getAccountHostClaim,
  hydrateAccountHostProfiles,
  isAccountHostPubliclyListable,
  listAccountHostDirectory,
  listSeededAccountHostFallback,
  searchAccountHosts,
  sortAccountHostsForDirectory,
} from "./account-hosts.ts";
import { define } from "../utils.ts";
import { trustedAtmosphereOrigins } from "./atmosphere-origins.ts";
import {
  createProxyClientKey,
  PROXY_CLIENT_KEY_HEADER,
} from "./proxy-client-key.ts";
import { legacyHostClaimEdgeResponse } from "./host-claim-legacy.ts";
import { isJsonMediaType, readResponseTextWithLimit } from "./security.ts";
import { safeBrowserNavigationUrl } from "./browser-navigation.ts";
import { isBrowserDocumentRequest } from "./canonical-origin.ts";
import { EdgeStaleCache } from "./edge-cache.ts";
import { CLIENT_JWKS_PATH, IS_STAGING } from "./env.ts";
import { hostCatalogEntry } from "./host-catalog.ts";
import { isPlaceholderHostDescription } from "./host-friendly.ts";

const APPVIEW_BASE_URL = Deno.env.get("ATMOSPHERE_APPVIEW_URL")?.trim() ||
  Deno.env.get("APPVIEW_BASE_URL")?.trim() ||
  "";

const DEFAULT_APPVIEW_FETCH_TIMEOUT_MS = 5000;
const MIN_APPVIEW_FETCH_TIMEOUT_MS = 1000;
const HOST_CLAIM_ROUTE_FETCH_TIMEOUT_MS = 20_000;
const OAUTH_FLOW_ROUTE_FETCH_TIMEOUT_MS = 30_000;
const MAX_APPVIEW_HANDOFF_BODY_BYTES = 64 * 1024;
const DEFAULT_APPVIEW_REQUEST_BODY_BYTES = 256 * 1024;
const MAX_APPVIEW_HTML_BYTES = 4 * 1024 * 1024;
const MAX_APPVIEW_JSON_BYTES = 4 * 1024 * 1024;
const APPVIEW_ASSET_PROXY_PREFIX = "/_appview/assets/";
const APPVIEW_ASSET_SOURCE_PREFIX = "/assets/";
const STANDARD_SITE_PUBLICATION_WELL_KNOWN_PREFIX =
  "/.well-known/site.standard.publication/";
const DERIVED_MEDIA_REDIRECT_ORIGINS_ENV = "DERIVED_MEDIA_REDIRECT_ORIGINS";

const APPVIEW_FETCH_TIMEOUT_MS = appviewFetchTimeoutMs(
  Deno.env.get("APPVIEW_FETCH_TIMEOUT_MS"),
);

export function appviewFetchTimeoutMs(
  value: string | null | undefined,
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_APPVIEW_FETCH_TIMEOUT_MS;
  }
  return Math.max(MIN_APPVIEW_FETCH_TIMEOUT_MS, parsed);
}

/**
 * Keep the ordinary public-shell budget short while allowing routes that
 * intentionally wait on external identity infrastructure to finish. Host
 * claims can perform bounded handle/DID/contact lookups plus delivery or DNS.
 * OAuth flows resolve identity and authorization metadata, persist or consume
 * one-time state, and call PAR or token endpoints; their individual upstream
 * requests already have budgets longer than the default 5s proxy window.
 */
export function appviewPageFetchTimeoutMs(
  pathname: string,
  method: string,
  configured = APPVIEW_FETCH_TIMEOUT_MS,
): number {
  const normalizedMethod = method.toUpperCase();
  const hostClaim = (normalizedMethod === "GET" ||
    normalizedMethod === "HEAD" ||
    normalizedMethod === "POST") &&
    /^\/hosts\/[^/]+\/claim$/.test(pathname);
  if (hostClaim) {
    return Math.max(configured, HOST_CLAIM_ROUTE_FETCH_TIMEOUT_MS);
  }
  const oauthFlow = (pathname === "/oauth/login" &&
    (normalizedMethod === "GET" || normalizedMethod === "POST")) ||
    ((pathname === "/oauth/create" || pathname === "/oauth/callback") &&
      normalizedMethod === "GET");
  return oauthFlow
    ? Math.max(configured, OAUTH_FLOW_ROUTE_FETCH_TIMEOUT_MS)
    : configured;
}

export interface PublicHostDetail {
  host: AccountHost | null;
  claim: AccountHostClaim | null;
}

export const appviewAssetProxyMiddleware = define.middleware(
  async (ctx) => {
    if (!shouldProxyAppviewAsset(ctx.url)) {
      return await ctx.next();
    }

    const proxied = await proxyAppviewPageResponse(
      appviewAssetSourceUrl(ctx.url),
      ctx.req,
    ).catch(
      (err) => {
        console.error("[appview] asset proxy failed:", err);
        return appviewEarlyProxyUnavailable(ctx.url.pathname);
      },
    );
    if (proxied) {
      proxied.headers.set("x-atmosphere-appview-asset-proxy", "1");
      return proxied;
    }
    return await ctx.next();
  },
);

export const appviewEarlyProxyMiddleware = define.middleware(async (ctx) => {
  const retiredHostClaim = await legacyHostClaimEdgeResponse(ctx.url, ctx.req);
  if (retiredHostClaim) return retiredHostClaim;

  const activeSessionDocument = shouldProxyActiveSessionDocument(
    ctx.url.pathname,
    ctx.req,
  );
  if (
    !shouldProxyAppviewBeforeSession(ctx.url.pathname) &&
    !activeSessionDocument
  ) {
    return await ctx.next();
  }

  const proxied = await (
    ctx.url.pathname.startsWith("/api/")
      ? proxyAppviewApiResponse(ctx.url, ctx.req)
      : proxyAppviewPageResponse(ctx.url, ctx.req)
  ).catch((err) => {
    if (err instanceof AppviewProxyBodyTooLargeError) {
      return new Response("request body too large", {
        status: 413,
        headers: {
          "cache-control": "no-store",
          "content-type": "text/plain; charset=utf-8",
        },
      });
    }
    // The message can hold the whole address, with someone's handle in it.
    console.error(
      `[appview] early proxy failed ${ctx.url.pathname} ${
        err instanceof Error ? err.name : typeof err
      }`,
    );
    return appviewEarlyProxyUnavailable(ctx.url.pathname);
  });
  if (proxied) {
    proxied.headers.set("x-atmosphere-appview-early-proxy", "1");
    if (activeSessionDocument) {
      proxied.headers.set("cache-control", "private, no-store");
    }
    return proxied;
  }
  return await ctx.next();
});

export function shouldProxyAppviewBeforeSession(pathname: string): boolean {
  if (isEdgeOwnedOauthDocument(pathname)) return false;
  if (isEdgeRenderedPublicDirectory(pathname)) return false;
  return pathname === "/hosts" || pathname.startsWith("/hosts/") ||
    pathname === "/account" || pathname.startsWith("/account/") ||
    pathname === "/admin" || pathname.startsWith("/admin/") ||
    pathname === "/login/select" ||
    pathname === "/oauth" || pathname.startsWith("/oauth/") ||
    pathname === "/api/hosts" || pathname.startsWith("/api/hosts/") ||
    pathname === "/api/account" || pathname.startsWith("/api/account/") ||
    pathname === "/api/admin" || pathname.startsWith("/api/admin/") ||
    pathname === "/api/login/selection" ||
    pathname === "/api/login/account-hosts" ||
    pathname === "/api/registry" || pathname.startsWith("/api/registry/") ||
    pathname === "/api/appview/hosts" ||
    pathname.startsWith("/api/appview/hosts/") ||
    pathname === "/api/atproto/blob" ||
    pathname === "/api/identity/preview" ||
    pathname === "/api/me/avatar" ||
    pathname.startsWith(STANDARD_SITE_PUBLICATION_WELL_KNOWN_PREFIX);
}

/**
 * Public directory and shell pages normally render on the Deno edge. An
 * active account session, however, is minted and stored by the AppView. Send
 * only those personalized document requests to the authoritative runtime so
 * the global account control cannot appear signed out immediately after a
 * successful account switch. Anonymous pages remain edge-rendered.
 */
export function shouldProxyActiveSessionDocument(
  pathname: string,
  request: Request,
  appviewConfigured = appviewBaseUrl() !== null,
): boolean {
  if (!appviewConfigured || isEdgeOwnedOauthDocument(pathname)) return false;
  if (/^\/(?:apps|explore)(?:\/|$)/.test(pathname)) return false;
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") return false;
  if (!isBrowserDocumentRequest(request)) return false;
  return requestHasNonEmptyCookie(request.headers, "atmo_sid");
}

function requestHasNonEmptyCookie(headers: Headers, name: string): boolean {
  const raw = headers.get("cookie");
  if (!raw) return false;
  return raw.split(";").some((part) => {
    const cookie = part.trim();
    if (!cookie.startsWith(`${name}=`)) return false;
    return cookie.slice(name.length + 1).trim().length > 0;
  });
}

function shouldProxyAppviewAsset(
  url: URL,
  trustedOrigins = trustedAtmosphereOrigins(),
): boolean {
  return isGeneratedAppviewAssetPath(url.pathname) &&
    trustedOrigins.includes(url.origin.replace(/\/$/, ""));
}

function isGeneratedAppviewAssetPath(pathname: string): boolean {
  return pathname.startsWith(APPVIEW_ASSET_PROXY_PREFIX);
}

export function isGeneratedAppviewAssetPathForTest(pathname: string): boolean {
  return isGeneratedAppviewAssetPath(pathname);
}

export function shouldProxyAppviewAssetForTest(
  url: URL,
  trustedOrigins?: string[],
): boolean {
  return shouldProxyAppviewAsset(url, trustedOrigins);
}

function appviewAssetSourceUrl(url: URL): URL {
  const source = new URL(url);
  source.pathname = `${APPVIEW_ASSET_SOURCE_PREFIX}${
    url.pathname.slice(APPVIEW_ASSET_PROXY_PREFIX.length)
  }`;
  return source;
}

export function appviewAssetSourceUrlForTest(url: URL): URL {
  return appviewAssetSourceUrl(url);
}

function isEdgeOwnedOauthDocument(pathname: string): boolean {
  return pathname === "/oauth/client-metadata.json" ||
    pathname === "/oauth/jwks.json" ||
    pathname === CLIENT_JWKS_PATH;
}

function isEdgeRenderedPublicDirectory(pathname: string): boolean {
  return pathname === "/hosts";
}

function appviewEarlyProxyUnavailable(pathname: string): Response {
  const isApi = pathname.startsWith("/api/");
  return new Response(
    isApi
      ? JSON.stringify({ error: "appview_unavailable" })
      : "This page is temporarily unavailable.",
    {
      status: 503,
      headers: {
        "cache-control": "no-store",
        "content-type": isApi
          ? "application/json; charset=utf-8"
          : "text/plain; charset=utf-8",
      },
    },
  );
}

export function appviewBaseUrl(): string | null {
  return APPVIEW_BASE_URL ? APPVIEW_BASE_URL.replace(/\/+$/, "") : null;
}

/** The anonymous shell must receive complete signup choices without a local DB. */
export async function createAccountHostsFromAppview(input: {
  query?: string;
  includeOpen?: boolean;
  includeInvite?: boolean;
  clientId?: string;
}): Promise<
  import("./create-account-hosts.ts").CreateAccountHostOption[] | null
> {
  const remote = appviewBaseUrl();
  if (!remote) return null;
  const params = new URLSearchParams({
    q: input.query ?? "",
    open: input.includeOpen === false ? "0" : "1",
    invite: input.includeInvite === false ? "0" : "1",
  });
  if (input.clientId) params.set("client_id", input.clientId);
  const result = await fetchAppviewJson<
    { hosts: import("./create-account-hosts.ts").CreateAccountHostOption[] }
  >(
    remote,
    `/api/login/account-hosts?${params}`,
  );
  if (!Array.isArray(result.hosts)) {
    throw new Error("invalid account host choices");
  }
  return result.hosts;
}

export async function listHostsFromAppview(
  input: AccountHostDirectoryOptions = {},
): Promise<AccountHostDirectoryResult> {
  const publicInput = { ...input, publicOnly: true };
  const remote = appviewBaseUrl();
  if (remote) {
    const params = new URLSearchParams();
    if (input.query) params.set("q", input.query);

    if (input.sort) params.set("sort", input.sort);
    if (input.signupStatus && input.signupStatus !== "all") {
      params.set("signup", input.signupStatus);
    }
    for (const status of input.signupStatuses ?? []) {
      params.append("signup", status);
    }
    if (input.verificationStatus && input.verificationStatus !== "all") {
      params.set("verification", input.verificationStatus);
    }
    if (input.hasSignupUrl) params.set("hasSignupUrl", "1");
    if (input.trustedOnly) params.set("trusted", "1");
    if (input.page) params.set("page", String(input.page));
    if (input.pageSize) params.set("pageSize", String(input.pageSize));
    const qs = params.toString();
    const payload = await fetchAppviewJson<unknown>(
      remote,
      `/api/appview/hosts${qs ? `?${qs}` : ""}`,
    );
    if (Array.isArray(payload)) {
      // Keep rolling deployments compatible with the pre-pagination appview,
      // which returned the host array directly.
      return hostDirectoryResultForHosts(
        publicInput,
        payload as AccountHost[],
      );
    }
    const result = payload as AccountHostDirectoryResult;
    const hosts = result.hosts.filter((host) =>
      isAccountHostPubliclyListable(host)
    );
    return {
      ...result,
      hosts,
    };
  }
  return await listPublicAccountHosts(publicInput);
}

export async function getHostDetailFromAppview(
  host: string,
): Promise<PublicHostDetail> {
  const remote = appviewBaseUrl();
  if (remote) {
    const detail = await fetchAppviewJson<PublicHostDetail>(
      remote,
      `/api/appview/hosts/${encodeURIComponent(host)}`,
    );
    return detail.host && !isAccountHostPubliclyListable(detail.host)
      ? { host: null, claim: null }
      : detail;
  }
  return await getPublicHostDetail(host);
}

export async function proxyAppviewResponse(
  pathWithSearch: string,
  currentUrl?: URL,
  requestHeaders?: Headers,
): Promise<Response | null> {
  const remote = appviewBaseUrl();
  if (!remote) return null;
  const url = appviewTargetUrl(remote, pathWithSearch);
  if (currentUrl && url.origin === currentUrl.origin) return null;
  const res = await fetch(url, {
    headers: await appviewJsonHeaders(requestHeaders),
    redirect: "manual",
    signal: AbortSignal.timeout(APPVIEW_FETCH_TIMEOUT_MS),
  });
  if (isRedirectResponse(res)) {
    await res.body?.cancel().catch(() => {});
    throw new Error("appview JSON request returned a redirect");
  }
  const headers = proxiedHeaders(res.headers, { page: false });
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export async function proxyAppviewPageResponse(
  currentUrl: URL,
  request: Request,
): Promise<Response | null> {
  const remote = appviewBaseUrl();
  if (!remote) return null;
  const url = appviewTargetUrl(
    remote,
    `${currentUrl.pathname}${currentUrl.search}`,
  );
  if (url.origin === currentUrl.origin) return null;
  const bodyless = request.method === "GET" || request.method === "HEAD";
  const requestBody = await appviewProxyRequestBody(
    currentUrl,
    request,
    bodyless,
  );

  const res = await fetch(url, {
    method: request.method,
    headers: await appviewPageHeaders(
      request.headers,
      currentUrl,
      bodyless,
    ),
    body: requestBody,
    redirect: "manual",
    signal: AbortSignal.timeout(
      appviewPageFetchTimeoutMs(currentUrl.pathname, request.method),
    ),
  });
  const headers = proxiedHeaders(res.headers, { page: true });

  const location = headers.get("location");
  if (location || isRedirectResponse(res)) {
    const rewritten = location
      ? rewriteAppviewUrl(location, remote, currentUrl)
      : null;
    if (!rewritten) {
      await res.body?.cancel().catch(() => {});
      return unsafeAppviewRedirectResponse(false);
    }
    headers.set("location", rewritten);
  }

  const contentType = headers.get("content-type") ?? "";
  if (!contentType.includes("text/html")) {
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  }

  // Fresh renderers may derive absolute URLs from the AppView request origin.
  // Keep this bounded rewrite even when releases match: stream-through is not
  // safe until every proxied renderer consumes the signed public origin when
  // constructing URLs, forms, metadata, and defaults.
  const bounded = await readResponseTextWithLimit(res, MAX_APPVIEW_HTML_BYTES);
  if (!bounded.ok) throw new Error(`appview HTML ${bounded.error}`);
  const body = rewriteAppviewHtml(bounded.text, remote, currentUrl);
  headers.delete("content-encoding");
  headers.delete("etag");
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export async function proxyAppviewApiResponse(
  currentUrl: URL,
  request: Request,
): Promise<Response | null> {
  const remote = appviewBaseUrl();
  if (!remote) return null;
  const url = appviewTargetUrl(
    remote,
    `${currentUrl.pathname}${currentUrl.search}`,
  );
  if (url.origin === currentUrl.origin) return null;
  const bodyless = request.method === "GET" || request.method === "HEAD";
  const requestBody = await appviewProxyRequestBody(
    currentUrl,
    request,
    bodyless,
  );

  const res = await fetch(url, {
    method: request.method,
    headers: await appviewRequestHeaders(request.headers, currentUrl),
    body: requestBody,
    redirect: "manual",
    signal: AbortSignal.timeout(APPVIEW_FETCH_TIMEOUT_MS),
  });
  const headers = proxiedHeaders(res.headers, { page: false });
  const location = headers.get("location");
  if (location || isRedirectResponse(res)) {
    const rewritten = location
      ? rewriteAppviewApiUrl(location, remote, currentUrl)
      : null;
    if (!rewritten) {
      await res.body?.cancel().catch(() => {});
      return unsafeAppviewRedirectResponse(true);
    }
    headers.set("location", rewritten);
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

class AppviewProxyBodyTooLargeError extends Error {}

function shouldBufferAppviewRequestBody(pathname: string): boolean {
  return pathname === "/login/select";
}

async function appviewProxyRequestBody(
  currentUrl: URL,
  request: Request,
  bodyless: boolean,
): Promise<BodyInit | undefined> {
  if (bodyless) return undefined;
  const maxBytes = appviewRequestBodyLimit(currentUrl.pathname);
  rejectDeclaredAppviewBodySize(request, maxBytes);
  if (!shouldBufferAppviewRequestBody(currentUrl.pathname)) {
    return request.body
      ? limitedRequestBodyStream(request.body, maxBytes)
      : undefined;
  }
  if (request.headers.get("x-atmosphere-login-bodyless") === "1") {
    return undefined;
  }

  if (!request.body) return undefined;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_APPVIEW_HANDOFF_BODY_BYTES) {
      await reader.cancel();
      throw new AppviewProxyBodyTooLargeError();
    }
    chunks.push(value);
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function appviewRequestBodyLimit(pathname: string): number {
  if (shouldBufferAppviewRequestBody(pathname)) {
    return MAX_APPVIEW_HANDOFF_BODY_BYTES;
  }
  return DEFAULT_APPVIEW_REQUEST_BODY_BYTES;
}

function rejectDeclaredAppviewBodySize(
  request: Request,
  maxBytes: number,
): void {
  const raw = request.headers.get("content-length");
  if (!raw) return;
  if (!/^\d{1,12}$/.test(raw)) throw new AppviewProxyBodyTooLargeError();
  const declaredLength = Number(raw);
  if (!Number.isSafeInteger(declaredLength) || declaredLength > maxBytes) {
    throw new AppviewProxyBodyTooLargeError();
  }
}

function limitedRequestBodyStream(
  source: ReadableStream<Uint8Array>,
  maxBytes: number,
): ReadableStream<Uint8Array> {
  let total = 0;
  return source.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      async transform(chunk, controller) {
        total += chunk.byteLength;
        if (total > maxBytes) {
          await source.cancel().catch(() => {});
          controller.error(new AppviewProxyBodyTooLargeError());
          return;
        }
        controller.enqueue(chunk);
      },
    }),
  );
}

export function shouldBufferAppviewRequestBodyForTest(
  pathname: string,
): boolean {
  return shouldBufferAppviewRequestBody(pathname);
}

export async function appviewProxyRequestBodyForTest(
  currentUrl: URL,
  request: Request,
): Promise<BodyInit | undefined> {
  const bodyless = request.method === "GET" || request.method === "HEAD";
  return await appviewProxyRequestBody(currentUrl, request, bodyless);
}

export function appviewRequestBodyLimitForTest(pathname: string): number {
  return appviewRequestBodyLimit(pathname);
}

export function appviewTargetUrlForTest(
  remote: string,
  pathWithSearch: string,
): URL {
  return appviewTargetUrl(remote, pathWithSearch);
}

// Staging has no inventory worker. Read just the anonymous public listing,
// never proxy a visitor's request, cookies, search, or account operations.
const stagingDirectory = IS_STAGING
  ? new EdgeStaleCache<AccountHost[]>({
    freshMs: 5 * 60_000,
    staleMs: 30 * 60_000,
    maxEntries: 1,
  })
  : null;

export async function loadStagingDirectory(
  readPage: (path: string) => Promise<AccountHostDirectoryResult> = (path) =>
    fetchAppviewJson<AccountHostDirectoryResult>(
      "https://atmosphereaccount.com",
      path,
    ),
): Promise<AccountHost[]> {
  const hosts = new Map<string, AccountHost>();
  // The directory API caps pages at 72. Match the signup discovery limit.
  const pageSize = 72;
  const limit = 1000;
  for (let page = 1; page <= Math.ceil(limit / pageSize); page++) {
    const result = await readPage(
      `/api/appview/hosts?page=${page}&pageSize=${pageSize}`,
    );
    if (
      !Array.isArray(result.hosts) || result.page !== page ||
      !Number.isSafeInteger(result.total) || result.total < 0
    ) {
      throw new Error("Invalid public host directory page");
    }
    for (const host of result.hosts) {
      if (hosts.size === limit) break;
      hosts.set(host.host, stagingHostCopy(host));
    }
    if (page * pageSize >= result.total) break;
  }
  return [...hosts.values()];
}

/** Preview this build's directory copy even when the production index was
 * written by an earlier release. As in syncHostCatalog, protect operator
 * edits, but our old stand-in sentence was never theirs. Only presentation
 * fields change, never URLs or signup evidence. */
function stagingHostCopy(host: AccountHost): AccountHost {
  const entry = hostCatalogEntry(host.host);
  if (!entry) return host;
  if (host.verificationStatus !== "observed") {
    return entry.description && isPlaceholderHostDescription(host.description)
      ? { ...host, description: entry.description }
      : host;
  }
  const published = !!host.serviceRecordUri;
  // Another account means another picture, which production hasn't fetched yet.
  const account = !published && entry.profileHandle &&
      entry.profileHandle !== host.profileHandle
    ? { profileHandle: entry.profileHandle, profileDid: null, avatarUrl: null }
    : null;
  return {
    ...host,
    ...account,
    displayName: published && host.displayName && host.displayName !== host.host
      ? host.displayName
      : entry.name ?? host.displayName,
    description: published && !isPlaceholderHostDescription(host.description)
      ? host.description
      : entry.description ?? host.description,
    dataLocation: published && host.dataLocation
      ? host.dataLocation
      : entry.dataLocation ?? host.dataLocation,
  };
}

/** Who runs a host, going by its public listing alone: the account its host
 * record was published from, which has to be the one that claimed it. */
export function publishedHostClaim(host: AccountHost): AccountHostClaim | null {
  if (host.verificationStatus === "observed") return null;
  const publisher = host.serviceRecordUri?.match(/^at:\/\/([^/]+)\//)?.[1];
  if (!publisher || publisher !== host.claimDid || !host.claimHandle) {
    return null;
  }
  const claimedAt = host.operatorListingOptedAt ?? host.updatedAt;
  return {
    host: host.host,
    claimantDid: publisher,
    claimantHandle: host.claimHandle,
    method: "oauth_atproto_account",
    claimedAt,
    verifiedAt: claimedAt,
    updatedAt: host.updatedAt,
  };
}

/** A host staging copied from production, and who runs it there. Claims stay in
 * production's database, so staging would otherwise say nobody does. Only for
 * showing: changing a host still takes a claim in this site's own database. */
export async function stagingHostDetail(
  hostId: string,
): Promise<PublicHostDetail | null> {
  if (!stagingDirectory) return null;
  const hosts = await stagingDirectory.get("hosts", loadStagingDirectory);
  const host = hosts.find((row) => row.host === hostId.toLowerCase());
  return host ? { host, claim: publishedHostClaim(host) } : null;
}

/** The hosts an account runs in production, for staging's Manage page. */
export async function stagingManagedHosts(did: string): Promise<AccountHost[]> {
  if (!stagingDirectory) return [];
  const hosts = await stagingDirectory.get("hosts", loadStagingDirectory);
  return hosts.filter((host) => publishedHostClaim(host)?.claimantDid === did);
}

type SignupStatus = "open" | "invite_required";
const signupIndex = new EdgeStaleCache<ReadonlyMap<string, SignupStatus>>({
  maxEntries: 1,
  freshMs: 5 * 60_000,
  staleMs: 5 * 60_000,
});

/** The discovery worker runs on production. A preview needs its public
 * eligibility results only. Never forward a search, client ID or user data,
 * and never take a redirect or service endpoint from this response. */
export function previewSignupIndex(): Promise<
  ReadonlyMap<string, SignupStatus>
> {
  return signupIndex.get("direct", async () => {
    const result = await fetchAppviewJson<{ hosts: unknown }>(
      "https://atmosphereaccount.com",
      "/api/login/account-hosts",
    );
    return directSignupIndex(result.hosts);
  });
}

export function directSignupIndex(
  rows: unknown,
): ReadonlyMap<string, SignupStatus> {
  if (!Array.isArray(rows)) throw new Error("Invalid public signup list");
  const direct = new Map<string, SignupStatus>();
  for (const row of rows) {
    if (
      row?.oauthAccountCreation === true && typeof row.host === "string" &&
      (row.signupStatus === "open" || row.signupStatus === "invite_required")
    ) direct.set(row.host, row.signupStatus);
  }
  return direct;
}

export async function listPublicAccountHosts(
  input: AccountHostDirectoryOptions = {},
  loadDirectory: (
    input: AccountHostDirectoryOptions,
  ) => Promise<AccountHostDirectoryResult> = listAccountHostDirectory,
): Promise<AccountHostDirectoryResult> {
  const publicInput = { ...input, publicOnly: true };
  if (stagingDirectory) {
    const hosts = await stagingDirectory.get("hosts", loadStagingDirectory);
    return hostDirectoryResultForHosts(publicInput, hosts);
  }
  // The directory read is authoritative. Let failures reach EdgeStaleCache so
  // it can retain a last-known-good value; converting an outage to an empty
  // success would replace both the in-process stale value and the CDN entry.
  const result = await loadDirectory(publicInput);
  let visibleHosts = result.hosts;
  if (visibleHosts.length > 0) {
    visibleHosts = await hydrateAccountHostProfiles(visibleHosts).catch(
      (err) => {
        console.warn("[appview] hydrate account host profiles failed:", err);
        return visibleHosts;
      },
    );
  }
  // Keep the SQL projection cheap, then enforce the full URL/reachability
  // policy on hydrated rows as a defense against unsafe legacy signup URLs.
  visibleHosts = visibleHosts.filter((host) =>
    isAccountHostPubliclyListable(host, publicInput.now)
  );
  return { ...result, hosts: visibleHosts };
}

export function hostDirectoryResultForHosts(
  input: AccountHostDirectoryOptions,
  sourceHosts: AccountHost[],
): AccountHostDirectoryResult {
  const sort = input.sort ?? DEFAULT_ACCOUNT_HOST_SORT;
  const pageSize = positiveDirectoryInteger(input.pageSize, 24, 200);
  const filteredHosts = sourceHosts.filter((host) => {
    if (input.publicOnly && !isAccountHostPubliclyListable(host, input.now)) {
      return false;
    }
    if (input.hasSignupUrl && !host.signupUrl) return false;
    if (
      input.trustedOnly && host.verificationStatus !== "claimed" &&
      host.verificationStatus !== "verified" && host.source !== "seeded"
    ) return false;
    if (input.signupStatuses?.length) {
      if (!input.signupStatuses.includes(host.signupStatus)) return false;
    } else if (
      input.signupStatus && input.signupStatus !== "all" &&
      host.signupStatus !== input.signupStatus
    ) return false;
    if (
      input.verificationStatus && input.verificationStatus !== "all" &&
      host.verificationStatus !== input.verificationStatus
    ) return false;
    return true;
  });
  const { hosts, close } = searchAccountHosts(
    sortAccountHostsForDirectory(filteredHosts, sort),
    input.query,
    sort,
  );
  const total = hosts.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(
    pageCount,
    positiveDirectoryInteger(input.page, 1),
  );
  return {
    hosts: hosts.slice((page - 1) * pageSize, page * pageSize),
    total,
    page,
    pageSize,
    sort,
    ...(close && { close }),
  };
}

function positiveDirectoryInteger(
  value: number | undefined,
  fallback: number,
  max = Number.MAX_SAFE_INTEGER,
): number {
  if (!Number.isFinite(value) || value == null) return fallback;
  return Math.min(max, Math.max(1, Math.floor(value)));
}

export async function getPublicHostDetail(
  hostId: string,
  loadHost: (hostId: string) => Promise<AccountHost | null> = getAccountHost,
): Promise<PublicHostDetail> {
  if (stagingDirectory) {
    const copy = await stagingHostDetail(hostId);
    if (!copy?.host || !isAccountHostPubliclyListable(copy.host)) {
      return { host: null, claim: null };
    }
    const own = await getAccountHostClaim(copy.host.host).catch(() => null);
    return { host: copy.host, claim: own ?? copy.claim };
  }
  // A failed primary lookup is not the same as a missing host. Propagate the
  // failure so stale data remains usable and a cold request returns 503 rather
  // than caching a false 404. Optional profile/claim enrichment stays
  // best-effort below.
  let host = await loadHost(hostId);
  if (host && !isAccountHostPubliclyListable(host)) host = null;
  if (host) {
    host = (await hydrateAccountHostProfiles([host]).catch((err) => {
      console.warn("[appview] hydrate host profile failed:", err);
      return [host as AccountHost];
    }))[0] ?? host;
  }
  const claim = host
    ? await getAccountHostClaim(host.host).catch(() => null)
    : null;
  return { host, claim };
}

export function seededHostDetailFallback(hostId: string): AccountHost | null {
  const normalized = hostId.trim().toLowerCase();
  if (!normalized) return null;
  return listSeededAccountHostFallback().find((host) =>
    host.host === normalized
  ) ?? null;
}

async function appviewPageHeaders(
  requestHeaders: Headers,
  currentUrl: URL,
  bodyless: boolean,
): Promise<Headers> {
  const headers = await appviewRequestHeaders(requestHeaders, currentUrl);
  if (bodyless) headers.delete("content-type");
  return headers;
}

async function appviewRequestHeaders(
  requestHeaders: Headers,
  currentUrl: URL,
): Promise<Headers> {
  const headers = new Headers();
  for (
    const name of [
      "accept",
      "accept-language",
      "cookie",
      "content-type",
      "origin",
      "referer",
      "sec-fetch-site",
      "user-agent",
      "x-atmosphere-login",
      "x-atmosphere-login-bodyless",
    ]
  ) {
    const value = requestHeaders.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("x-forwarded-host", currentUrl.host);
  headers.set("x-forwarded-proto", currentUrl.protocol.replace(":", ""));
  headers.set("x-atmosphere-public-origin", currentUrl.origin);
  headers.set(
    PROXY_CLIENT_KEY_HEADER,
    await createProxyClientKey(requestHeaders),
  );
  return headers;
}

function proxiedHeaders(
  source: Headers,
  options: { page: boolean },
): Headers {
  const headers = new Headers(source);
  headers.set("x-atmosphere-appview-proxy", "1");
  if (options.page) headers.set("x-atmosphere-appview-page-proxy", "1");
  for (const header of HOP_BY_HOP_RESPONSE_HEADERS) {
    headers.delete(header);
  }
  for (const header of INFRA_RESPONSE_HEADERS) {
    headers.delete(header);
  }
  const providerHeaders: string[] = [];
  for (const [header] of headers) {
    const name = header.toLowerCase();
    if (
      PROVIDER_RESPONSE_HEADER_PREFIXES.some((prefix) =>
        name.startsWith(prefix)
      )
    ) {
      providerHeaders.push(header);
    }
  }
  for (const header of providerHeaders) {
    headers.delete(header);
  }
  return headers;
}

const HOP_BY_HOP_RESPONSE_HEADERS = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
];

const INFRA_RESPONSE_HEADERS = [
  "alt-svc",
  "content-encoding",
  "content-length",
  "etag",
  "server",
  "x-atmosphere-render-origin",
];

const PROVIDER_RESPONSE_HEADER_PREFIXES = [
  "x-hikari-",
  "x-railway-",
];

export function proxiedHeadersForTest(
  source: Headers,
  options: { page?: boolean } = {},
): Headers {
  return proxiedHeaders(source, { page: options.page ?? false });
}

export function appviewRequestHeadersForTest(
  requestHeaders: Headers,
  currentUrl: URL,
): Promise<Headers> {
  return appviewRequestHeaders(requestHeaders, currentUrl);
}

function rewriteAppviewHtml(
  body: string,
  remote: string,
  currentUrl: URL,
): string {
  const remoteBase = appviewBaseUrlForRewrite(remote);
  return body
    .replaceAll(
      `${remoteBase}${APPVIEW_ASSET_SOURCE_PREFIX}`,
      `${currentUrl.origin}${APPVIEW_ASSET_PROXY_PREFIX}`,
    )
    .replaceAll(remoteBase, currentUrl.origin)
    .replaceAll(
      /(["'(=])\/assets\//g,
      `$1${APPVIEW_ASSET_PROXY_PREFIX}`,
    );
}

export function rewriteAppviewHtmlForTest(
  body: string,
  remote: string,
  currentUrl: URL,
): string {
  return rewriteAppviewHtml(body, remote, currentUrl);
}

function rewriteAppviewUrl(
  value: string,
  remote: string,
  currentUrl: URL,
): string | null {
  try {
    const remoteUrl = new URL(remote);
    const target = new URL(value, remoteUrl);
    const candidate = target.origin === remoteUrl.origin
      ? `${currentUrl.origin}${target.pathname}${target.search}${target.hash}`
      : target.toString();
    return safeBrowserNavigationUrl(candidate, currentUrl.toString(), {
      // AppView validates the app and callback before it sends an answer: the
      // account someone chose, or the host for a new one.
      allowLoopbackCallback: currentUrl.pathname === "/login/select" ||
        currentUrl.pathname === "/oauth/create",
    });
  } catch {
    return null;
  }
}

/**
 * Media cache hits intentionally leave Atmosphere for a signed object-store
 * URL. Limit that exceptional API redirect to exact configured origins and
 * the query shape emitted by the SigV4 cache implementation. Other AppView
 * redirects retain the existing browser-navigation policy (OAuth handoffs,
 * account completion, and same-origin redirects).
 */
function rewriteAppviewApiUrl(
  value: string,
  remote: string,
  currentUrl: URL,
  derivedMediaOrigins: ReadonlySet<string> =
    configuredDerivedMediaRedirectOrigins(),
): string | null {
  const rewritten = rewriteAppviewUrl(value, remote, currentUrl);
  if (!rewritten) return null;
  let target: URL;
  try {
    target = new URL(rewritten, currentUrl);
  } catch {
    return null;
  }
  if (target.origin === currentUrl.origin) return target.toString();
  if (!isDerivedMediaApiPath(currentUrl.pathname)) return target.toString();
  return isAllowedDerivedMediaRedirect(target, derivedMediaOrigins)
    ? target.toString()
    : null;
}

function configuredDerivedMediaRedirectOrigins(): ReadonlySet<string> {
  let raw = "";
  try {
    raw = Deno.env.get(DERIVED_MEDIA_REDIRECT_ORIGINS_ENV)?.trim() ?? "";
  } catch {
    return new Set();
  }
  const origins = new Set<string>();
  for (const candidate of raw.split(",").slice(0, 8)) {
    const value = candidate.trim();
    if (!value) continue;
    try {
      const parsed = new URL(value);
      if (
        parsed.protocol === "https:" && !parsed.username &&
        !parsed.password && !parsed.search && !parsed.hash
      ) {
        origins.add(parsed.origin);
      }
    } catch {
      // Invalid entries are ignored; an empty allowlist fails closed.
    }
  }
  return origins;
}

function isDerivedMediaApiPath(pathname: string): boolean {
  return pathname === "/api/atproto/blob" ||
    /^\/api\/registry\/(?:banner|og-banner)\/[^/]+$/.test(pathname) ||
    /^\/api\/registry\/project-og\/[^/]+$/.test(pathname) ||
    /^\/api\/registry\/screenshot\/[^/]+\/[0-3]$/.test(pathname);
}

function isAllowedDerivedMediaRedirect(
  target: URL,
  allowedOrigins: ReadonlySet<string>,
): boolean {
  if (
    !allowedOrigins.has(target.origin) || target.protocol !== "https:" ||
    target.username || target.password || target.hash || target.pathname === "/"
  ) return false;
  const expectedKeys = [
    "X-Amz-Algorithm",
    "X-Amz-Credential",
    "X-Amz-Date",
    "X-Amz-Expires",
    "X-Amz-Signature",
    "X-Amz-SignedHeaders",
  ];
  const keys = [...target.searchParams.keys()];
  if (
    keys.length !== expectedKeys.length ||
    expectedKeys.some((key) => target.searchParams.getAll(key).length !== 1)
  ) return false;
  if (
    target.searchParams.get("X-Amz-Algorithm") !== "AWS4-HMAC-SHA256" ||
    target.searchParams.get("X-Amz-SignedHeaders") !== "host" ||
    !/^\d{8}T\d{6}Z$/.test(
      target.searchParams.get("X-Amz-Date") ?? "",
    ) ||
    !/^[a-f0-9]{64}$/.test(
      target.searchParams.get("X-Amz-Signature") ?? "",
    ) ||
    !/^[^/\s?&#]+\/\d{8}\/[a-z0-9-]{1,63}\/s3\/aws4_request$/.test(
      target.searchParams.get("X-Amz-Credential") ?? "",
    )
  ) return false;
  const expires = Number(target.searchParams.get("X-Amz-Expires"));
  return Number.isInteger(expires) && expires >= 1 && expires <= 604_800;
}

export function rewriteAppviewUrlForTest(
  value: string,
  remote: string,
  currentUrl: URL,
): string | null {
  return rewriteAppviewUrl(value, remote, currentUrl);
}

export function rewriteAppviewApiUrlForTest(
  value: string,
  remote: string,
  currentUrl: URL,
  derivedMediaOrigins: readonly string[],
): string | null {
  return rewriteAppviewApiUrl(
    value,
    remote,
    currentUrl,
    new Set(derivedMediaOrigins.map((origin) => new URL(origin).origin)),
  );
}

function isRedirectResponse(response: Response): boolean {
  return response.status >= 300 && response.status < 400;
}

function unsafeAppviewRedirectResponse(api: boolean): Response {
  return new Response(
    api
      ? JSON.stringify({ error: "appview_unsafe_redirect" })
      : "This page returned an unsafe redirect.",
    {
      status: 502,
      headers: {
        "cache-control": "no-store",
        "content-type": api
          ? "application/json; charset=utf-8"
          : "text/plain; charset=utf-8",
      },
    },
  );
}

function appviewBaseUrlForRewrite(remote: string): string {
  return remote.replace(/\/+$/, "");
}

async function fetchAppviewJson<T>(
  baseUrl: string,
  path: string,
  requestHeaders?: Headers,
): Promise<T> {
  const url = appviewTargetUrl(baseUrl, path);
  const res = await fetch(url, {
    headers: await appviewJsonHeaders(requestHeaders),
    redirect: "manual",
    signal: AbortSignal.timeout(APPVIEW_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`appview request failed: HTTP ${res.status}`);
  }
  if (!isJsonMediaType(res.headers.get("content-type"))) {
    await res.body?.cancel().catch(() => {});
    throw new Error("appview returned a non-JSON response");
  }
  const bounded = await readResponseTextWithLimit(res, MAX_APPVIEW_JSON_BYTES);
  if (!bounded.ok) throw new Error(`appview JSON ${bounded.error}`);
  return JSON.parse(bounded.text) as T;
}

function appviewTargetUrl(remote: string, pathWithSearch: string): URL {
  const target = new URL(remote);
  const path = new URL(pathWithSearch, "https://appview-path.invalid");
  target.pathname = path.pathname;
  target.search = path.search;
  target.hash = "";
  return target;
}

async function appviewJsonHeaders(
  requestHeaders?: Headers,
): Promise<Headers> {
  const headers = new Headers({ accept: "application/json" });
  if (requestHeaders) {
    headers.set(
      PROXY_CLIENT_KEY_HEADER,
      await createProxyClientKey(requestHeaders),
    );
  }
  return headers;
}

export async function appviewJsonHeadersForTest(
  requestHeaders?: Headers,
): Promise<Headers> {
  return await appviewJsonHeaders(requestHeaders);
}
