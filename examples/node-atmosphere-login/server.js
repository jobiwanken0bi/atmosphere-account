import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import {
  atprotoLoopbackClientMetadata,
  JoseKey,
  NodeOAuthClient,
  requestLocalLock,
} from "@atproto/oauth-client-node";
import { createAtmosphereLogin } from "./atmosphere-login-server.js";

const port = Number(process.env.PORT ?? 3000);
const LOCAL = `http://127.0.0.1:${port}`;
const origin = process.env.APP_ORIGIN ?? LOCAL;
const local = origin === LOCAL;

const returnUri = `${origin}/login/callback`; // The picker comes back here
const redirectUri = `${origin}/oauth/callback`; // The person’s host comes back here
const scope = "atproto"; // Only who they are. Ask for more if you need it.

const clientMetadata = local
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
    client_uri: origin,
    application_type: "web",
    redirect_uris: [redirectUri],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    scope,
    dpop_bound_access_tokens: true,
    token_endpoint_auth_method: "private_key_jwt",
    token_endpoint_auth_signing_alg: "ES256",
    jwks_uri: `${origin}/oauth/jwks.json`,
  };

const picker = createAtmosphereLogin({
  clientId: clientMetadata.client_id,
  returnUri,
  signup: true, // startSignup() can ask a host for a new account
  // On more than one server, add a `replayStore` they all share.
});

// Keep these three in your database. Memory is emptied by every restart.
const sessions = new Map(); // Your own logins: cookie value -> { did, handle }
const store = (map = new Map()) => ({
  get: (key) => map.get(key),
  set: (key, value) => void map.set(key, value),
  del: (key) => void map.delete(key),
});
const oauth = new NodeOAuthClient({
  clientMetadata,
  keyset: local
    ? undefined
    : [await JoseKey.fromImportable(process.env.OAUTH_PRIVATE_KEY, "key-1")],
  stateStore: store(),
  sessionStore: store(),
  requestLock: requestLocalLock,
});

const cookie = (name, value, maxAge) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax` +
  (local ? "" : "; Secure");
const readCookie = (req, name) =>
  req.headers.cookie?.split("; ").find((pair) => pair.startsWith(`${name}=`))
    ?.slice(name.length + 1);

const routes = {
  "GET /": (req) => {
    const person = sessions.get(readCookie(req, "session"));
    return page(
      person
        ? `<p>Logged in as ${person.handle}</p>
<form method="post" action="/logout"><button>Log Out</button></form>`
        : `<a href="/login" data-atmosphere-login>Login with Atmosphere</a>
<a href="/signup" data-atmosphere-login="create" data-atmosphere-theme="light">Create an Account</a>
<form action="/login/handle">
  <label>Or enter your handle <input name="handle" autocomplete="username" spellcheck="false" required></label>
  <button>Log In</button>
</form>
<script
  src="https://login.atmosphereaccount.com/sdk/1.1.0/atmosphere-login.js"
  integrity="sha384-w9DpH8bVBXYCGoLyIJYxZdbjkpOp71285Zq+i0tNnj5AnY9C9FxWcZsYRr4rlDed"
  crossorigin="anonymous"
  async
></script>`,
    );
  },

  // 1. Send them to the picker.
  "GET /login": () => {
    const { url, cookie } = picker.start();
    return redirect(url, cookie);
  },
  // The same, for someone who needs an account first.
  "GET /signup": () => {
    const { url, cookie } = picker.start({ create: true });
    return redirect(url, cookie);
  },

  // 2. They chose an account. Now ask their host whether it’s theirs.
  "GET /login/callback": async (req) => {
    const result = await picker.finish(req);
    if (!result.ok) {
      if (!result.cancelled) console.warn("Login failed:", result.code);
      return redirect("/", result.cookie);
    }
    // Or they want a new one, at the host they chose.
    if (result.signupHost) return startSignup(result.signupHost, result.cookie);
    return startOAuth(result.account, result.cookie);
  },

  // Or skip the picker, so people can still log in when it’s down.
  "GET /login/handle": async (req) => {
    // Only from your own page, so no other site can choose the account.
    if (!fromOwnPage(req)) return redirect("/");
    const typed = new URL(req.url, origin).searchParams.get("handle") ?? "";
    const handle = typed.trim().replace(/^@/, "");
    return startOAuth(await oauth.identityResolver.resolve(handle));
  },

  // 3. Their host says who they are. Only now are they logged in.
  "GET /oauth/callback": async (req) => {
    const params = new URL(req.url, origin).searchParams;
    const { session, state } = await oauth.callback(params);
    const { did } = session;
    const [attempt, chosen, handle] = state.split(" ");
    // The same browser that started, and the account they chose, unless it’s new.
    const sameBrowser = attempt === readCookie(req, "attempt");
    if (!sameBrowser || (chosen && chosen !== did)) {
      await session.signOut();
      return redirect("/", cookie("attempt", "", 0));
    }
    const id = randomUUID();
    sessions.set(id, { did, handle: handle ?? await findHandle(did) });
    return redirect(
      "/",
      cookie("session", id, 60 * 60 * 24 * 30),
      cookie("attempt", "", 0),
    );
  },

  "POST /logout": async (req) => {
    const id = readCookie(req, "session");
    const person = sessions.get(id);
    sessions.delete(id);
    const elsewhere = [...sessions.values()].some(({ did }) => did === person?.did);
    if (person && !elsewhere) {
      await oauth.revoke(person.did).catch(console.warn);
    }
    return redirect("/", cookie("session", "", 0));
  },

  // Hosts read these two once you’re online.
  "GET /oauth/client-metadata.json": () => json(oauth.clientMetadata),
  "GET /oauth/jwks.json": () => json(oauth.jwks),
};

/** Older browsers don’t send the first header. */
const fromOwnPage = ({ headers }) =>
  headers["sec-fetch-site"]
    ? headers["sec-fetch-site"] === "same-origin"
    : headers.referer?.startsWith(`${origin}/`);

/** Ask the person’s host whether this account is theirs. */
async function startOAuth({ did, handle }, ...cookies) {
  const attempt = randomUUID();
  // This stays in your `stateStore`. Their host never sees it.
  const state = [attempt, did, handle].join(" ");
  const url = await oauth.authorize(did, { scope, state });
  return redirect(url, ...cookies, cookie("attempt", attempt, 900));
}

/** Ask this host for a new account. Nobody knows its DID yet. */
async function startSignup(host, ...cookies) {
  const attempt = randomUUID();
  const url = await oauth.authorize(host, {
    scope,
    state: attempt,
    prompt: "create",
  });
  return redirect(url, ...cookies, cookie("attempt", attempt, 3600));
}

/** What to call a new account. The DID will do if its handle doesn’t work. */
async function findHandle(did) {
  const { handle } = await oauth.identityResolver.resolve(did);
  return handle === "handle.invalid" ? did : handle;
}

const page = (body) => ({
  headers: { "content-type": "text/html; charset=utf-8" },
  body: `<!doctype html><title>Example App</title>${body}`,
});
const json = (value) => ({
  headers: { "content-type": "application/json" },
  body: JSON.stringify(value),
});
const redirect = (location, ...cookies) => ({
  status: 303,
  headers: { location: String(location), "set-cookie": cookies.filter(Boolean) },
});

createServer(async (req, res) => {
  let answer;
  try {
    const { pathname } = new URL(req.url, origin);
    answer = await routes[`${req.method} ${pathname}`]?.(req) ??
      { status: 404, body: "Not found" };
  } catch (error) {
    console.error(error);
    answer = redirect("/");
  }
  res.writeHead(answer.status ?? 200, {
    "cache-control": "no-store",
    ...answer.headers,
  }).end(answer.body);
}).listen(port, () => console.log(`Open ${origin}`));
