import { randomUUID } from "node:crypto";
import {
  atprotoLoopbackClientMetadata,
  JoseKey,
  NodeOAuthClient,
  type OAuthClientMetadataInput,
  requestLocalLock,
} from "@atproto/oauth-client-node";
import { cookies } from "next/headers";

const LOCAL = "http://127.0.0.1:3000";
export const origin = process.env.APP_ORIGIN ?? LOCAL;
const local = origin === LOCAL;

export const returnUri = `${origin}/login/callback`; // The picker comes back here
const redirectUri = `${origin}/oauth/callback`; // The person’s host comes back here
const scope = "atproto"; // Only who they are. Ask for more if you need it.

export const clientMetadata: OAuthClientMetadataInput = local
  // On your own computer the client ID lists both addresses. Nothing to register.
  ? atprotoLoopbackClientMetadata(
    "http://localhost/?" + new URLSearchParams([
      ["scope", scope],
      ["redirect_uri", redirectUri],
      ["redirect_uri", returnUri],
    ]),
  )
  : {
    client_id: `${origin}/oauth/client-metadata.json`,
    client_name: "Example App",
    client_uri: origin as `https://${string}`,
    application_type: "web",
    redirect_uris: [redirectUri as `https://${string}`],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    scope,
    dpop_bound_access_tokens: true,
    token_endpoint_auth_method: "private_key_jwt",
    token_endpoint_auth_signing_alg: "ES256",
    jwks_uri: `${origin}/oauth/jwks.json`,
  };

// Keep all three in your database. Memory is emptied by every restart, and
// serverless hosting doesn’t share it.
const store = <T>(map = new Map<string, T>()) => ({
  get: (key: string) => map.get(key),
  set: (key: string, value: T) => void map.set(key, value),
  del: (key: string) => void map.delete(key),
});
type Person = { did: string; handle: string };
const createStores = () => ({
  sessions: new Map<string, Person>(), // Your own logins, by cookie value
  stateStore: store<any>(),
  sessionStore: store<any>(),
});
const kept = globalThis as unknown as {
  stores?: ReturnType<typeof createStores>;
  oauth?: Promise<NodeOAuthClient>;
};
const { sessions, ...oauthStores } = kept.stores ??= createStores();

/** Made on first use, so building the site doesn’t need the key. */
export const getOAuth = () => kept.oauth ??= createOAuth();
async function createOAuth() {
  return new NodeOAuthClient({
    clientMetadata,
    keyset: local
      ? undefined
      : [await JoseKey.fromImportable(process.env.OAUTH_PRIVATE_KEY!, "key-1")],
    ...oauthStores,
    requestLock: requestLocalLock,
  });
}

const cookie = (maxAge: number) => ({
  path: "/",
  maxAge,
  httpOnly: true,
  sameSite: "lax" as const,
  secure: !local,
});

/** The account someone typed in, when they skip the picker. */
export async function findPerson(typed: string): Promise<Person> {
  const oauth = await getOAuth();
  const handle = typed.trim().replace(/^@/, "");
  return await oauth.identityResolver.resolve(handle);
}

/** Ask the person’s host whether the account they chose is theirs. */
export async function startOAuth({ did, handle }: Person): Promise<URL> {
  const attempt = randomUUID();
  (await cookies()).set("attempt", attempt, cookie(900));
  const oauth = await getOAuth();
  // This stays in your `stateStore`. Their host never sees it.
  const state = [attempt, did, handle].join(" ");
  return await oauth.authorize(did, { scope, state });
}

/** Ask this host for a new account. Nobody knows its DID yet. */
export async function startSignup(host: string): Promise<URL> {
  const attempt = randomUUID();
  (await cookies()).set("attempt", attempt, cookie(3600));
  const oauth = await getOAuth();
  return await oauth.authorize(host, { scope, state: attempt, prompt: "create" });
}

/** Their host says who they are. Only now are they logged in. */
export async function finishOAuth(params: URLSearchParams): Promise<boolean> {
  const jar = await cookies();
  const oauth = await getOAuth();
  const { session, state } = await oauth.callback(params);
  const { did } = session;
  const started = jar.get("attempt")?.value;
  jar.delete("attempt");
  const [attempt, chosen, handle] = state!.split(" ");
  // The same browser that started, and the account they chose, unless it’s new.
  if (attempt !== started || (chosen && chosen !== did)) {
    await session.signOut();
    return false;
  }
  const id = randomUUID();
  sessions.set(id, { did, handle: handle ?? await findHandle(did) });
  jar.set("session", id, cookie(60 * 60 * 24 * 30));
  return true;
}

/** What to call a new account. The DID will do if its handle doesn’t work. */
async function findHandle(did: string): Promise<string> {
  const oauth = await getOAuth();
  const { handle } = await oauth.identityResolver.resolve(did);
  return handle === "handle.invalid" ? did : handle;
}

export async function currentPerson(): Promise<Person | undefined> {
  return sessions.get((await cookies()).get("session")?.value ?? "");
}

export async function logOut(): Promise<void> {
  const jar = await cookies();
  const id = jar.get("session")?.value ?? "";
  const person = sessions.get(id);
  sessions.delete(id);
  jar.delete("session");
  const elsewhere = [...sessions.values()].some(({ did }) => did === person?.did);
  if (person && !elsewhere) {
    await (await getOAuth()).revoke(person.did).catch(console.warn);
  }
}
