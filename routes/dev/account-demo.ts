import { define } from "../../utils.ts";
import { IS_DEV } from "../../lib/env.ts";
import {
  buildSessionCookie,
  createSession,
  peekSessionUser,
} from "../../lib/session.ts";
import { setAppUserType } from "../../lib/account-types.ts";
import {
  addRememberedAccountCookies,
  readRememberedAccountsFromHeader,
  type RememberedAccount,
} from "../../lib/remembered-accounts.ts";

const DEMO_ACCOUNTS: RememberedAccount[] = [
  {
    did: "did:plc:aaaccountdemoone",
    handle: "alice.bsky.social",
    pdsUrl: "https://bsky.social",
  },
  {
    did: "did:plc:aaaccountdemotwo",
    handle: "personal.site",
    pdsUrl: "https://pds.personal.site",
  },
];

export const handler = define.handlers({
  async GET(ctx) {
    if (!IS_DEV) return new Response("Not found", { status: 404 });

    let user = await peekSessionUser(ctx.req);
    let sessionCookie: string | null = null;
    if (!user) {
      user = {
        did: "did:plc:aaaccountdemocurrent",
        handle: "you.bsky.social",
      };
      const sessionValue = await createSession(user);
      sessionCookie = buildSessionCookie(sessionValue);
      await setAppUserType({
        did: user.did,
        handle: user.handle,
        displayName: "You",
        accountType: "user",
      });
    }

    const currentAccount: RememberedAccount = {
      did: user.did,
      handle: user.handle,
    };
    const existing = await readRememberedAccountsFromHeader(
      ctx.req.headers.get("cookie"),
    ).catch(() => []);
    const seed = uniqueAccounts([
      ...existing,
      ...DEMO_ACCOUNTS,
    ]);
    const rememberedCookies = await addRememberedAccountCookies(
      seed,
      currentAccount,
    );

    const headers = new Headers({
      "cache-control": "no-store",
      "location": "/account",
    });
    if (sessionCookie) headers.append("set-cookie", sessionCookie);
    for (const cookie of rememberedCookies) {
      headers.append("set-cookie", cookie);
    }

    return new Response(null, {
      status: 303,
      headers,
    });
  },
});

function uniqueAccounts(accounts: RememberedAccount[]): RememberedAccount[] {
  const out: RememberedAccount[] = [];
  const seen = new Set<string>();
  for (const account of accounts) {
    if (!account.did || seen.has(account.did)) continue;
    seen.add(account.did);
    out.push(account);
  }
  return out;
}
