import { useSignal } from "@preact/signals";
import { useEffect, useId } from "preact/hooks";
import { buildAtmosphereLoginUrl } from "../lib/atmosphere-login-sdk.ts";
import {
  type AtmosphereLoginButtonMode,
  atmosphereLoginScriptSnippet,
  loginButtonSnippet,
} from "../lib/atmosphere-login-snippets.ts";

interface RegisteredLoginApp {
  clientId: string;
  appName: string;
  appUri: string;
  logoUri: string | null;
  allowedReturnUris: string[];
  status: string;
  reviewStatus: string;
}

interface TokenVerification {
  ok: boolean;
  message: string;
  payload?: Record<string, unknown> | null;
}

interface VerificationCheck {
  label: string;
  ok: boolean;
  detail: string;
}

const BUTTON_MODES: AtmosphereLoginButtonMode[] = ["redirect", "popup"];

function randomState(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(
    /=+$/,
    "",
  );
}

export default function AtmosphereLoginConsole(
  { defaultOrigin }: { defaultOrigin: string },
) {
  const initialOrigin = defaultAtmosphereOrigin(defaultOrigin);
  const atmosphereOrigin = useSignal(initialOrigin);
  const clientId = useSignal(
    new URL("/examples/atmosphere-login/client-metadata.json", initialOrigin)
      .toString(),
  );
  const returnUri = useSignal(
    new URL("/examples/atmosphere-login/callback", initialOrigin).toString(),
  );
  const scope = useSignal("atproto");
  const mode = useSignal<AtmosphereLoginButtonMode>("redirect");
  const state = useSignal(randomState());
  const copied = useSignal<string | null>(null);
  const registeredApps = useSignal<RegisteredLoginApp[]>([]);
  const selectedClientId = useSignal("");
  const appsLoaded = useSignal(false);
  const appsLoadError = useSignal(false);
  const verificationToken = useSignal("");
  const verification = useSignal<TokenVerification | null>(null);
  const verifying = useSignal(false);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  useEffect(() => {
    let active = true;
    fetch("/api/account/developer/apps", {
      headers: { accept: "application/json" },
    })
      .then((response) => response.ok ? response.json() : { apps: [] })
      .then((body) => {
        if (!active) return;
        const apps = Array.isArray(body.apps) ? body.apps : [];
        registeredApps.value = apps;
        appsLoaded.value = true;
        appsLoadError.value = false;
        if (apps.length > 0 && !selectedClientId.value) {
          applyRegisteredApp(apps[0]);
        }
      })
      .catch(() => {
        if (!active) return;
        appsLoaded.value = true;
        appsLoadError.value = true;
      });
    return () => {
      active = false;
    };
  }, []);

  function applyRegisteredApp(app: RegisteredLoginApp) {
    selectedClientId.value = app.clientId;
    clientId.value = app.clientId;
    if (app.allowedReturnUris[0]) {
      returnUri.value = app.allowedReturnUris[0];
    }
  }

  function selectRegisteredApp(value: string) {
    selectedClientId.value = value;
    const app = registeredApps.value.find((entry) => entry.clientId === value);
    if (app) applyRegisteredApp(app);
  }

  function selectButtonMode(nextMode: AtmosphereLoginButtonMode) {
    mode.value = nextMode;
    if (!selectedClientId.value && isReferenceCallbackUri(returnUri.value)) {
      const nextReturnUri = referenceCallbackUri(
        nextMode,
        atmosphereOrigin.value,
      );
      if (nextReturnUri) returnUri.value = nextReturnUri;
    }
  }

  function pickerUrl(): string {
    if (!atmosphereOrigin.value || !clientId.value || !returnUri.value) {
      return "";
    }
    try {
      return buildAtmosphereLoginUrl({
        atmosphereOrigin: atmosphereOrigin.value,
        clientId: clientId.value,
        returnUri: returnUri.value,
        state: state.value || randomState(),
        scope: scope.value || null,
      });
    } catch {
      return "";
    }
  }

  function regenerateState() {
    state.value = randomState();
  }

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      copied.value = key;
      setTimeout(() => {
        if (copied.value === key) copied.value = null;
      }, 1500);
    } catch {
      // Clipboard writes are best-effort in local/insecure contexts.
    }
  }

  async function verifySelectionToken() {
    const token = verificationToken.value.trim();
    if (!token) {
      verification.value = {
        ok: false,
        message: "Paste a selection_token first.",
        payload: null,
      };
      return;
    }
    verifying.value = true;
    try {
      const response = await fetch("/api/login/selection", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          token,
          client_id: clientId.value,
          return_uri: returnUri.value,
          state: state.value,
          iss: atmosphereOrigin.value,
        }),
      });
      const body = await response.json().catch(() => null);
      verification.value = {
        ok: response.ok && Boolean(body?.active) && Boolean(body?.bound),
        message: response.ok && body?.active && body?.bound
          ? "Signature, expiry, and callback bindings passed."
          : body?.error || "The token is not active.",
        payload: isRecord(body?.payload) ? body.payload : null,
      };
    } catch (error) {
      verification.value = {
        ok: false,
        message: error instanceof Error ? error.message : String(error),
        payload: null,
      };
    } finally {
      verifying.value = false;
    }
  }

  const url = pickerUrl();
  const selectedApp =
    registeredApps.value.find((app) =>
      app.clientId === selectedClientId.value
    ) ?? null;
  const callbackShape = JSON.stringify(
    {
      query: {
        selection_token:
          "eyJhbGciOiJFUzI1NiIsInR5cCI6ImF0bW9zcGhlcmUtbG9naW4rand0...",
        client_id: clientId.value,
        state: state.value,
        did: "did:plc:example",
        handle: "alice.example",
        iss: atmosphereOrigin.value,
      },
      selection_token_claims: {
        iss: atmosphereOrigin.value,
        aud: clientId.value,
        sub: "did:plc:example",
        handle: "alice.example",
        return_uri: returnUri.value,
        state: state.value,
        scope: scope.value || "atproto",
        pds_url: "https://bsky.social",
        app_name: selectedApp?.appName || "Example App",
        iat: 1767225600,
        exp: 1767225900,
        jti: "short-lived-replay-key",
      },
    },
    null,
    2,
  );
  const htmlSnippet = `${
    loginButtonSnippet({
      clientId: clientId.value,
      appName: selectedApp?.appName || "Example App",
      appUri: selectedApp?.appUri || null,
      logoUri: selectedApp?.logoUri || null,
    }, {
      returnUri: returnUri.value,
      scope: scope.value,
      mode: mode.value,
    })
  }
${atmosphereLoginScriptSnippet(atmosphereOrigin.value)}`;
  const verifierSnippet =
    `import { verifyAtmosphereLoginCallback } from "@atmosphere/login/server";

const result = await verifyAtmosphereLoginCallback({
  url: request.url,
  publicJwk,
  expectedIssuer: "${atmosphereOrigin.value}",
  expectedClientId: "${clientId.value}",
  expectedState: stateFromSession,
  expectedReturnUri: "${returnUri.value}",
  replayStore,
});

if (!result.ok) throw new Error(result.error);
const { sub: did, handle, pds_url } = result.claims;`;
  const verificationChecks = buildVerificationChecks(
    verification.value,
    clientId.value,
    returnUri.value,
    state.value,
  );

  return (
    <div class="docs-blocks">
      <h3>Make a Picker Link</h3>
      <div>
        <div class="list">
          <div class="cell cell-drop">
            <label for={`${id}-app`}>Your App</label>
            <select
              id={`${id}-app`}
              value={selectedClientId.value}
              onChange={(event) =>
                selectRegisteredApp(
                  (event.currentTarget as HTMLSelectElement).value,
                )}
            >
              {registeredApps.value.length === 0 && (
                <option value="">
                  {appsLoaded.value ? "Example app" : "Loading your apps…"}
                </option>
              )}
              {registeredApps.value.map((app) => (
                <option value={app.clientId} key={app.clientId}>
                  {app.appName} ({loginAppStatusLabel(app.status)})
                </option>
              ))}
            </select>
          </div>
          <Field
            id={`${id}-origin`}
            label="Picker"
            type="url"
            value={atmosphereOrigin.value}
            onInput={(value) => (atmosphereOrigin.value = value)}
          />
          <Field
            id={`${id}-client`}
            label="Client ID"
            type="url"
            value={clientId.value}
            onInput={(value) => (clientId.value = value)}
          />
          {selectedApp && selectedApp.allowedReturnUris.length > 0
            ? (
              <div class="cell cell-drop">
                <label for={`${id}-return`}>Return URL</label>
                <select
                  id={`${id}-return`}
                  value={returnUri.value}
                  onChange={(event) =>
                    returnUri.value =
                      (event.currentTarget as HTMLSelectElement).value}
                >
                  {selectedApp.allowedReturnUris.map((uri) => (
                    <option value={uri} key={uri}>{uri}</option>
                  ))}
                </select>
              </div>
            )
            : (
              <Field
                id={`${id}-return`}
                label="Return URL"
                type="url"
                value={returnUri.value}
                onInput={(value) => (returnUri.value = value)}
              />
            )}
          <Field
            id={`${id}-scope`}
            label="Scope Hint"
            type="text"
            value={scope.value}
            onInput={(value) => (scope.value = value)}
          />
          <div class="cell">
            <label for={`${id}-state`}>State</label>
            <input
              id={`${id}-state`}
              type="text"
              autocomplete="off"
              spellcheck={false}
              value={state.value}
              onInput={(event) =>
                state.value = (event.currentTarget as HTMLInputElement).value}
            />
            <button
              type="button"
              class="gel gel-silver gel-sm"
              aria-label="Make a New State"
              onClick={regenerateState}
            >
              New
            </button>
          </div>
        </div>
        <p class="list-note">
          {selectedApp
            ? `Using the saved URLs for ${selectedApp.appName}.`
            : appsLoadError.value
            ? "Your apps couldn’t load. The example app still works."
            : "Log in and register an app to use its saved URLs here."}
        </p>
      </div>

      <div class="segments" role="radiogroup" aria-label="Opens as">
        {BUTTON_MODES.map((option) => (
          <label key={option}>
            <input
              type="radio"
              class="sr-only"
              name={`${id}-mode`}
              value={option}
              checked={mode.value === option}
              onChange={() => selectButtonMode(option)}
            />
            {option === "redirect" ? "Redirect" : "Popup"}
          </label>
        ))}
      </div>

      <div class="docs-hero-actions">
        <a
          class="gel"
          href={url || undefined}
          aria-disabled={url ? undefined : "true"}
        >
          Open Picker
        </a>
        <button
          type="button"
          class="gel gel-silver"
          disabled={!url}
          aria-live="polite"
          onClick={() => copy(url, "url")}
        >
          {copied.value === "url" ? "Copied" : "Copy Link"}
        </button>
        <a
          class="gel gel-silver"
          href="/examples/atmosphere-login/client-metadata.json"
          target="_blank"
          rel="noopener noreferrer"
        >
          Example Metadata
          <span class="sr-only">(opens in a new tab)</span>
        </a>
      </div>

      {url && <Snippet label="Picker Link" text={url} />}
      <Snippet
        label="What Comes Back"
        text={callbackShape}
        copied={copied.value === "payload"}
        onCopy={() => copy(callbackShape, "payload")}
      />
      <Snippet
        label="Button HTML"
        text={htmlSnippet}
        copied={copied.value === "html"}
        onCopy={() => copy(htmlSnippet, "html")}
      />
      <Snippet
        label="Checking It on Your Server"
        text={verifierSnippet}
        copied={copied.value === "verifier"}
        onCopy={() => copy(verifierSnippet, "verifier")}
      />

      <h3>Check a Token</h3>
      <div>
        <div class="list">
          <div class="cell cell-stack">
            <label for={`${id}-token`}>selection_token</label>
            <textarea
              id={`${id}-token`}
              rows={4}
              spellcheck={false}
              value={verificationToken.value}
              onInput={(event) =>
                verificationToken.value =
                  (event.currentTarget as HTMLTextAreaElement).value}
              placeholder="eyJhbGciOiJFUzI1NiIs…"
            />
          </div>
          {verificationChecks.map((check) => (
            <div class="cell" key={check.label}>
              <span class="cell-main">
                {check.label}
                <small>{check.detail}</small>
              </span>
              <span class="cell-value">{check.ok ? "Pass" : "Fail"}</span>
            </div>
          ))}
        </div>
        <p class="list-note">
          Checks the signature, client ID, state and return URL, just as your
          callback should.
        </p>
      </div>
      <div role="status">
        {verification.value && (
          <p
            class={verification.value.ok
              ? "notice notice-good"
              : "notice notice-bad"}
          >
            {verification.value.message}
          </p>
        )}
      </div>
      <div>
        <button
          type="button"
          class="gel"
          disabled={verifying.value}
          onClick={verifySelectionToken}
        >
          {verifying.value ? "Checking…" : "Check Token"}
        </button>
      </div>
    </div>
  );
}

function Field(
  { id, label, type, value, onInput }: {
    id: string;
    label: string;
    type: "text" | "url";
    value: string;
    onInput: (value: string) => void;
  },
) {
  return (
    <div class="cell cell-drop">
      <label for={id}>{label}</label>
      <input
        id={id}
        type={type}
        autocomplete="off"
        spellcheck={false}
        value={value}
        onInput={(event) =>
          onInput((event.currentTarget as HTMLInputElement).value)}
      />
    </div>
  );
}

function defaultAtmosphereOrigin(origin: string): string {
  try {
    const url = new URL(origin || "https://login.atmosphereaccount.com");
    if (
      url.protocol === "https:" &&
      (url.hostname === "atmosphereaccount.com" ||
        url.hostname === "www.atmosphereaccount.com")
    ) {
      return "https://login.atmosphereaccount.com";
    }
    return url.origin;
  } catch {
    return "https://login.atmosphereaccount.com";
  }
}

function referenceCallbackUri(
  mode: AtmosphereLoginButtonMode,
  origin: string,
): string | null {
  try {
    const url = new URL("/examples/atmosphere-login/callback", origin);
    if (mode === "popup") url.searchParams.set("mode", "popup");
    return url.toString();
  } catch {
    return null;
  }
}

function isReferenceCallbackUri(value: string): boolean {
  try {
    const url = new URL(value);
    return url.pathname === "/examples/atmosphere-login/callback" &&
      (url.search === "" || url.search === "?mode=popup");
  } catch {
    return false;
  }
}

function Snippet(
  { label, text, copied, onCopy }: {
    label: string;
    text: string;
    copied?: boolean;
    onCopy?: () => void;
  },
) {
  return (
    <figure class="docs-code">
      <figcaption>
        <span>{label}</span>
        {onCopy && (
          <button
            type="button"
            class="gel gel-slate gel-sm"
            aria-label={copied ? "Copied" : `Copy ${label}`}
            aria-live="polite"
            onClick={onCopy}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        )}
      </figcaption>
      <pre
        tabIndex={0}
        role="region"
        aria-label={label}
      ><code>{text}</code></pre>
    </figure>
  );
}

function loginAppStatusLabel(status: string): string {
  switch (status) {
    case "trusted":
      return "Trusted";
    case "blocked":
      return "Blocked";
    case "development":
      return "Development";
    default:
      return "Unverified";
  }
}

function buildVerificationChecks(
  verification: TokenVerification | null,
  expectedClientId: string,
  expectedReturnUri: string,
  expectedState: string,
): VerificationCheck[] {
  if (!verification) return [];
  const payload = verification.payload;
  return [
    {
      label: "Signature and expiry",
      ok: verification.ok,
      detail: verification.message,
    },
    {
      label: "Audience",
      ok: payload?.aud === expectedClientId,
      detail: `Expected ${expectedClientId}; token has ${
        typeof payload?.aud === "string" ? payload.aud : "missing aud"
      }.`,
    },
    {
      label: "Return URI",
      ok: payload?.return_uri === expectedReturnUri,
      detail: `Expected ${expectedReturnUri}; token has ${
        typeof payload?.return_uri === "string"
          ? payload.return_uri
          : "missing return_uri"
      }.`,
    },
    {
      label: "State",
      ok: payload?.state === expectedState,
      detail: `Expected ${expectedState}; token has ${
        typeof payload?.state === "string" ? payload.state : "missing state"
      }.`,
    },
  ];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
