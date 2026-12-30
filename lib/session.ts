/**
 * App-level session for the registry. After OAuth completes we mint a
 * random session ID, store the (DID, handle) pair in the `app_session`
 * table, and set an httpOnly cookie holding `<sid>.<hmac>`.
 *
 * The OAuth tokens themselves never leave the server.
 */
import { define, type SessionUser } from "../utils.ts";
import { type DbClient, withDb } from "./db.ts";
import { hmacSign, hmacVerify, randomB64u } from "./jose.ts";
import { IS_DEV, sessionSecret, sessionSecrets } from "./env.ts";
import { readRememberedAccounts } from "./remembered-accounts.ts";
import { getEffectiveAccountType } from "./account-types.ts";
import { lookupAccountHost, lookupAccountHostHint } from "./account-hosts.ts";
import { giveBackStoredLogin, loadSession } from "./oauth.ts";

const SESSION_COOKIE = "atmo_sid";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
function readCookieValue(req: Request, name: string): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return null;
  const target = cookieHeader.split(";").map((c) => c.trim()).find((c) =>
    c.startsWith(`${name}=`)
  );
  if (!target) return null;
  try {
    return decodeURIComponent(target.slice(name.length + 1));
  } catch {
    return null;
  }
}

export async function createSession(user: SessionUser): Promise<string> {
  const sid = randomB64u(24);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  await withDb(async (c) => {
    await c.execute({
      sql:
        `INSERT INTO app_session (id, did, handle, created_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
      args: [sid, user.did, user.handle, Date.now(), expiresAt],
    });
  });
  const sig = await hmacSign(sessionSecret(), sid);
  return `${sid}.${sig}`;
}

/** Who is logged in, read outside the normal middleware. Only the preview's own
 * tools need this. */
export async function peekSessionUser(
  req: Request,
): Promise<SessionUser | null> {
  return await readSessionCookie(req);
}

async function readSessionCookie(req: Request): Promise<SessionUser | null> {
  const value = readCookieValue(req, SESSION_COOKIE);
  if (!value) return null;
  const [sid, sig] = value.split(".");
  if (!sid || !sig) return null;
  const ok = await hmacVerify(sessionSecrets(), sid, sig);
  if (!ok) return null;

  return await withDb(async (c) => {
    const r = await c.execute({
      sql: `SELECT did, handle, created_at, expires_at
        FROM app_session WHERE id = ?`,
      args: [sid],
    });
    if (r.rows.length === 0) return null;
    const row = r.rows[0] as Record<string, unknown>;
    if (Number(row.expires_at) < Date.now()) {
      await c.execute({
        sql: `DELETE FROM app_session WHERE id = ?`,
        args: [sid],
      });
      return null;
    }
    return {
      did: String(row.did),
      handle: String(row.handle),
      loggedInAt: Number(row.created_at),
    };
  });
}

export async function destroySession(req: Request): Promise<void> {
  const value = readCookieValue(req, SESSION_COOKIE);
  if (!value) return;
  const [sid, sig] = value.split(".");
  if (!sid || !sig) return;
  const ok = await hmacVerify(sessionSecrets(), sid, sig);
  if (!ok) return;
  const released = await withDb((c) => endSession(c, sid));
  // Logged out already. The host hears about it in its own time.
  if (released) void giveBackStoredLogin(released.did, released.serialized);
}

/** Log this account out here on every device, in case one of them is in someone
 * else's hands. Only this account can ask. An old tab can be about another one,
 * or about a login that's over, and then this does nothing and says so. */
export async function destroyEverySession(
  req: Request,
  did: string,
): Promise<boolean> {
  const user = await readSessionCookie(req);
  if (user?.did !== did) return false;
  const { rows } = await withDb(async (c) => {
    await c.execute({
      sql: `DELETE FROM app_session WHERE did = ?`,
      args: [user.did],
    });
    return await c.execute({
      sql: `DELETE FROM oauth_session WHERE did = ? RETURNING value`,
      args: [user.did],
    });
  });
  const value = (rows[0] as Record<string, unknown> | undefined)?.value;
  if (value) void giveBackStoredLogin(user.did, String(value));
  return true;
}

/**
 * End one login. If that was the account's last one, also give up the
 * permission its host granted us, so nothing is left here for the next person
 * on a shared computer to pick up. Returns what was given up, so the host can
 * be told.
 */
export async function endSession(
  c: Pick<DbClient, "execute">,
  sid: string,
  now = Date.now(),
): Promise<{ did: string; serialized: string } | null> {
  const found = await c.execute({
    sql: `SELECT did FROM app_session WHERE id = ?`,
    args: [sid],
  });
  await c.execute({
    sql: `DELETE FROM app_session WHERE id = ?`,
    args: [sid],
  });
  const did = (found.rows[0] as Record<string, unknown> | undefined)?.did;
  if (!did) return null;
  const released = await c.execute({
    sql: `DELETE FROM oauth_session WHERE did = ? AND NOT EXISTS (
        SELECT 1 FROM app_session WHERE did = ? AND expires_at > ?
      ) RETURNING value`,
    args: [String(did), String(did), now],
  });
  const value = (released.rows[0] as Record<string, unknown> | undefined)
    ?.value;
  return value ? { did: String(did), serialized: String(value) } : null;
}

export function buildSessionCookie(value: string): string {
  const flags = [
    `Path=/`,
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    `HttpOnly`,
    `SameSite=Lax`,
  ];
  if (!IS_DEV) flags.push("Secure");
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; ${flags.join("; ")}`;
}

export function clearSessionCookie(): string {
  const flags = [`Path=/`, `Max-Age=0`, `HttpOnly`, `SameSite=Lax`];
  if (!IS_DEV) flags.push("Secure");
  return `${SESSION_COOKIE}=; ${flags.join("; ")}`;
}

export function shouldHydrateAccountDetails(
  pathname: string,
  appviewConfigured = isAppviewConfigured(),
  appviewOrigin = false,
): boolean {
  if (!appviewConfigured) return true;
  if (appviewOrigin) return true;
  return pathname.startsWith("/dev/");
}

const PUBLIC_MEDIA_PATH_PREFIXES = [
  "/api/registry/avatar/",
  "/api/registry/banner/",
  "/api/registry/og-banner/",
  "/api/registry/project-og/",
  "/api/registry/screenshot/",
] as const;

/**
 * Immutable/public media never consumes account state. Owner-preview icon
 * routes are deliberately excluded because their approval gate reads the
 * active session. Skipping session and
 * remembered-account hydration here prevents every signed-in page image from
 * performing an otherwise unrelated session/ownership database query.
 */
export function shouldBypassSessionForPublicMedia(
  method: string,
  pathname: string,
): boolean {
  if (method !== "GET" && method !== "HEAD") return false;
  return pathname === "/api/atproto/blob" ||
    pathname === "/api/registry/icons" ||
    pathname === "/api/registry/icons.zip" ||
    PUBLIC_MEDIA_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function configuredAppviewUrl(): URL | null {
  const raw = Deno.env.get("ATMOSPHERE_APPVIEW_URL")?.trim() ||
    Deno.env.get("APPVIEW_BASE_URL")?.trim();
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function isAppviewConfigured(): boolean {
  return configuredAppviewUrl() !== null;
}

function isAppviewOrigin(origin: string): boolean {
  return configuredAppviewUrl()?.origin === origin;
}

/**
 * Hydrates `ctx.state.user` from the session cookie. Always returns a
 * value (possibly null) so downstream code can rely on the property
 * being present.
 */
export const sessionMiddleware = define.middleware(async (ctx) => {
  if (
    shouldBypassSessionForPublicMedia(ctx.req.method, ctx.url.pathname)
  ) {
    ctx.state.user = null;
    ctx.state.rememberedAccounts = [];
    ctx.state.accountType = null;
    ctx.state.accountHost = null;
    return await ctx.next();
  }
  const rememberedAccountsPromise = readRememberedAccounts(ctx.req).catch(
    (err) => {
      if (IS_DEV) console.warn("remembered accounts read failed:", err);
      return [];
    },
  );
  try {
    // The picker never asks who is logged in here, so it works without that.
    ctx.state.user = ctx.url.pathname === "/login/select"
      ? null
      : await readSessionCookie(ctx.req);
    const rememberedAccounts = await rememberedAccountsPromise;
    ctx.state.rememberedAccounts = rememberedAccounts;

    if (
      ctx.state.user &&
      shouldHydrateAccountDetails(
        ctx.url.pathname,
        isAppviewConfigured(),
        isAppviewOrigin(ctx.url.origin),
      )
    ) {
      const accountTypePromise = getEffectiveAccountType(ctx.state.user.did)
        .catch(() => null);
      const accountHostPromise = loadSession(ctx.state.user.did)
        .then((oauthSession) =>
          oauthSession ? lookupAccountHost(oauthSession.pdsUrl) : null
        )
        .catch(() => null);
      const [accountType, accountHost] = await Promise.all([
        accountTypePromise,
        accountHostPromise,
      ]);
      ctx.state.accountType = accountType;
      ctx.state.accountHost = accountHost;
    } else {
      const remembered = ctx.state.user
        ? rememberedAccounts.find((account) =>
          account.did === ctx.state.user?.did
        )
        : null;
      ctx.state.accountType = null;
      ctx.state.accountHost = lookupAccountHostHint(remembered?.pdsUrl);
    }
  } catch (err) {
    if (IS_DEV) console.warn("session read failed:", err);
    ctx.state.user = null;
    ctx.state.accountType = null;
    ctx.state.accountHost = null;
    ctx.state.rememberedAccounts = await rememberedAccountsPromise;
  }
  return await ctx.next();
});
