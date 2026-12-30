import { LOGIN_SDK_RELEASE, loginSdkPath } from "./atmosphere-login-release.ts";

const LOGIN_ORIGIN = "https://login.atmosphereaccount.com";

/** The button: a link to the app's own login address, which works by itself.
 * The script only gives it its look. */
export function loginButtonSnippet(
  options: { atmosphereOrigin?: string; loginPath?: string } = {},
): string {
  const { atmosphereOrigin = LOGIN_ORIGIN, loginPath = "/login" } = options;
  return `<a href="${
    htmlAttr(loginPath)
  }" data-atmosphere-login>Login with Atmosphere</a>
${loginScriptSnippet(atmosphereOrigin)}`;
}

/** One exact version, which the browser refuses if a single byte is different.
 * It loads by itself, so if we're slow the rest of the page doesn't wait. */
function loginScriptSnippet(atmosphereOrigin = LOGIN_ORIGIN): string {
  const origin = normalizeOrigin(atmosphereOrigin);
  const attributes = [
    `src="${htmlAttr(origin)}${loginSdkPath("atmosphere-login.js")}"`,
    `integrity="${LOGIN_SDK_RELEASE.integrity["atmosphere-login.js"]}"`,
    'crossorigin="anonymous"',
    "async",
  ];
  if (origin !== LOGIN_ORIGIN) {
    attributes.push(`data-atmosphere-origin="${htmlAttr(origin)}"`);
  }
  return `<script\n  ${attributes.join("\n  ")}\n></script>`;
}

/** For an app without a server. The script keeps the state in the browser. */
export function browserOnlyButtonSnippet(
  options: {
    clientId: string;
    returnUri: string;
    atmosphereOrigin?: string;
    /** For making a new account, in an app that starts signups itself. */
    create?: boolean;
  },
): string {
  return `<button
  data-atmosphere-login${options.create ? '="create"\n  data-signup' : ""}
  data-client-id="${htmlAttr(options.clientId)}"
  data-return-uri="${htmlAttr(options.returnUri)}"
></button>
${loginScriptSnippet(options.atmosphereOrigin)}`;
}

/** Both halves of the server's part, ready to paste. */
export function loginServerSnippet(
  options: { clientId: string; returnUri: string; atmosphereOrigin?: string },
): string {
  const origin = normalizeOrigin(options.atmosphereOrigin ?? LOGIN_ORIGIN);
  let callbackPath = "/login/callback";
  try {
    callbackPath = new URL(options.returnUri).pathname;
  } catch {
    // Not a full address yet, so show the usual one.
  }
  const values: [string, string][] = [
    ["clientId", options.clientId],
    ["returnUri", options.returnUri],
  ];
  if (origin !== LOGIN_ORIGIN) values.push(["atmosphereOrigin", origin]);
  return `import { createAtmosphereLogin } from "./atmosphere-login-server.js";

const atmosphere = createAtmosphereLogin({
${
    values.map(([key, value]) => `  ${key}: ${JSON.stringify(value)},`)
      .join("\n")
  }
});

// GET /login
function startLogin() {
  const { url, cookie } = atmosphere.start();
  return new Response(null, {
    status: 302,
    headers: { location: url, "set-cookie": cookie },
  });
}

// GET ${callbackPath}
async function finishLogin(request) {
  const result = await atmosphere.finish(request);
  // Set result.cookie either way. It keeps Back working for another hour.
  if (!result.ok) return backToLogin(result.cookie);

  // They chose this account. Your own OAuth proves that it's theirs.
  return startOAuth(result.account.did, result.cookie);
}`;
}

function htmlAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function normalizeOrigin(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    return value.replace(/\/+$/, "");
  }
}
