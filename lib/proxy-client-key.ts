import { hmacSign, hmacVerify } from "./jose.ts";
import {
  BEHIND_RAILWAY_EDGE,
  reportIpSecret,
  sessionSecret,
  sessionSecrets,
} from "./env.ts";
import {
  configuredHttpsOriginForHttpRequest,
  isTrustedAtmosphereOrigin,
} from "./atmosphere-origins.ts";

export const PROXY_CLIENT_KEY_HEADER = "x-atmosphere-client-key";

const VERSION = "v1";
const MAX_AGE_SECONDS = 120;
const MAX_FUTURE_SKEW_SECONDS = 15;
const OPAQUE_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

interface ProxyClientKeyOptions {
  now?: number;
  identitySecret?: string;
  signingSecret?: string;
}

/** Create a short-lived, opaque caller identity for the Deno -> appview hop. */
export async function createProxyClientKey(
  requestHeaders: Headers,
  options: ProxyClientKeyOptions = {},
): Promise<string> {
  const issuedAt = Math.floor((options.now ?? Date.now()) / 1000);
  const address = bestEffortCallerAddress(requestHeaders);
  const opaqueKey = await hmacSign(
    options.identitySecret ?? reportIpSecret(),
    `${VERSION}\n${address}`,
  );
  const payload = `${VERSION}.${issuedAt}.${opaqueKey}`;
  const signature = await hmacSign(
    options.signingSecret ?? sessionSecret(),
    payload,
  );
  return `${payload}.${signature}`;
}

/** Verify an edge-issued caller identity. Invalid headers are never trusted. */
export async function readProxyClientKey(
  request: Request,
  options: ProxyClientKeyOptions = {},
): Promise<string | null> {
  const raw = request.headers.get(PROXY_CLIENT_KEY_HEADER)?.trim();
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 4) return null;
  const [version, issuedAtRaw, opaqueKey, signature] = parts;
  const issuedAt = Number(issuedAtRaw);
  if (
    version !== VERSION || !Number.isInteger(issuedAt) ||
    !OPAQUE_KEY_PATTERN.test(opaqueKey) || !signature
  ) return null;

  const now = Math.floor((options.now ?? Date.now()) / 1000);
  if (
    issuedAt > now + MAX_FUTURE_SKEW_SECONDS ||
    now - issuedAt > MAX_AGE_SECONDS
  ) return null;

  const payload = `${version}.${issuedAt}.${opaqueKey}`;
  const valid = await hmacVerify(
    options.signingSecret ?? sessionSecrets(),
    payload,
    signature,
  ).catch(() => false);
  return valid ? opaqueKey : null;
}

/**
 * Prefer the verified edge key; direct/local requests retain a best-effort
 * network identity so development and single-process deployments still work.
 */
export async function callerRequestIdentity(
  request: Request,
  options: ProxyClientKeyOptions = {},
): Promise<string> {
  const proxyKey = await readProxyClientKey(request, options);
  if (proxyKey) return `edge:${proxyKey}`;

  // Only public Atmosphere origins may use provider forwarding headers
  // directly. A request sent to the appview service without an edge-signed
  // key shares one deliberately coarse bucket, so attacker-controlled XFF
  // values cannot manufacture unlimited durable-rate-limit identities.
  let directOriginTrusted = false;
  try {
    const url = new URL(request.url);
    // The host ends HTTPS before the request gets here, so our own address
    // arrives as http. Without this every visitor shared one limit.
    directOriginTrusted = isTrustedAtmosphereOrigin(url.origin) ||
      configuredHttpsOriginForHttpRequest(url) !== null;
  } catch {
    directOriginTrusted = false;
  }
  return directOriginTrusted
    ? `network:${bestEffortCallerAddress(request.headers)}`
    : "network:untrusted-direct";
}

export function bestEffortCallerAddress(
  headers: Headers,
  behindRailwayEdge = BEHIND_RAILWAY_EDGE,
): string {
  const real = headers.get("x-real-ip")?.trim();
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  // Anyone can send a made-up X-Forwarded-For. Railway sets the other one.
  const address = behindRailwayEdge ? real || forwarded : forwarded || real;
  return address ? networkOf(address) : "anonymous";
}

/** One home or phone gets billions of IPv6 addresses, all sharing the first
 * four groups, so those are what identify it. */
function networkOf(address: string): string {
  if (!address.includes(":")) return address;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return mapped[1];
  const [head, tail] = address.toLowerCase().split("%")[0].split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const groups = tail === undefined ? start : [
    ...start,
    ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"),
    ...end,
  ];
  return `${
    groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":")
  }::/64`;
}
