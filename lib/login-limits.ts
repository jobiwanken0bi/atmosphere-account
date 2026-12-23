import { sha256B64u } from "./jose.ts";
import {
  checkDurableRateLimit,
  checkProxyAwareRateLimit,
  type RateLimitResult,
} from "./rate-limit.ts";

/** One person trying again and again shouldn't use up what everyone else at
 * their school or on their phone network shares. The first limit is only for
 * this account at this address, so nobody can lock someone else out. */
export async function withinLoginLimits(
  req: Request,
  handleOrDid: string,
): Promise<RateLimitResult> {
  const account = await sha256B64u(handleOrDid.replace(/^@/, "").toLowerCase());
  const again = await checkProxyAwareRateLimit(req, {
    scope: `oauth-login-start:${account}`,
    capacity: 10,
    refillMs: 60_000,
  });
  return again.ok
    ? await checkDurableRateLimit(req, {
      scope: "oauth-login-start",
      capacity: 300,
      refillMs: 60_000,
    })
    : again;
}
