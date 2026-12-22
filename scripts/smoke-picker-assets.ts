import {
  normalizePublicHosting,
  type PublicHosting,
} from "./artifact-digest-expectation.ts";

interface Options {
  pickerOrigin: string;
  assetOrigins: string[];
  clientId: string;
  returnUri: string;
  state: string;
  requireProxyHeaders: boolean;
  publicHosting: PublicHosting;
}

const DEFAULT_PICKER_ORIGIN = "https://login.atmosphereaccount.com";
const DEFAULT_PRIMARY_ORIGIN = "https://atmosphereaccount.com";
const DEFAULT_CLIENT_ID =
  `${DEFAULT_PRIMARY_ORIGIN}/examples/atmosphere-login/client-metadata.json`;
const DEFAULT_RETURN_URI =
  `${DEFAULT_PRIMARY_ORIGIN}/examples/atmosphere-login/callback`;

function usage(exitCode = 2): never {
  const write = exitCode === 0 ? console.log : console.error;
  write(
    [
      "Usage: deno task smoke:picker-assets [options]",
      "",
      "Checks that the hosted picker and its one script load, that nothing else",
      "is needed to draw it, and that signup search and handle suggestions",
      "return JSON on the picker origin without a cross-origin redirect.",
      "",
      "Options:",
      "  --public-hosting=deno-deploy|railway",
      "  --picker-origin=https://login.atmosphereaccount.com",
      "  --asset-origin=https://login.atmosphereaccount.com  Repeatable.",
      "  --client-id=https://atmosphereaccount.com/examples/atmosphere-login/client-metadata.json",
      "  --return-uri=https://atmosphereaccount.com/examples/atmosphere-login/callback",
      "  --state=smoke",
      "  --no-proxy-header  Do not require appview proxy headers on /assets.",
    ].join("\n"),
  );
  Deno.exit(exitCode);
}

function readFlag(args: string[], flag: string): string | null {
  const prefixed = args.find((arg) => arg.startsWith(`${flag}=`));
  if (prefixed) return prefixed.slice(flag.length + 1);
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] ?? null : null;
}

function readFlags(args: string[], flag: string): string[] {
  const values: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === flag && args[i + 1]) {
      values.push(args[i + 1]);
      i++;
      continue;
    }
    if (arg.startsWith(`${flag}=`)) values.push(arg.slice(flag.length + 1));
  }
  return values;
}

function normalizeOrigin(value: string, label: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} must be an absolute origin URL`);
  }
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`${label} must be an origin without a path`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`${label} must use http or https`);
  }
  return url.origin;
}

function parseOptions(): Options {
  const args = Deno.args.filter((arg) => arg !== "--");
  if (args.includes("--help") || args.includes("-h")) usage(0);

  const pickerOrigin = normalizeOrigin(
    readFlag(args, "--picker-origin") ??
      Deno.env.get("SMOKE_PICKER_ORIGIN") ??
      DEFAULT_PICKER_ORIGIN,
    "--picker-origin",
  );
  const envAssetOrigins = (Deno.env.get("SMOKE_PICKER_ASSET_ORIGINS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const assetOrigins = [
    ...readFlags(args, "--asset-origin"),
    ...envAssetOrigins,
  ].map((origin) => normalizeOrigin(origin, "--asset-origin"));
  const uniqueAssetOrigins = assetOrigins.length > 0
    ? [...new Set(assetOrigins)]
    : [DEFAULT_PICKER_ORIGIN, DEFAULT_PRIMARY_ORIGIN];

  return {
    publicHosting: normalizePublicHosting(
      readFlag(args, "--public-hosting") ??
        Deno.env.get("SMOKE_PUBLIC_HOSTING"),
    ),
    pickerOrigin,
    assetOrigins: uniqueAssetOrigins,
    clientId: readFlag(args, "--client-id") ??
      Deno.env.get("SMOKE_PICKER_CLIENT_ID") ??
      DEFAULT_CLIENT_ID,
    returnUri: readFlag(args, "--return-uri") ??
      Deno.env.get("SMOKE_PICKER_RETURN_URI") ??
      DEFAULT_RETURN_URI,
    state: readFlag(args, "--state") ??
      Deno.env.get("SMOKE_PICKER_STATE") ??
      `smoke-${Date.now()}`,
    requireProxyHeaders: !args.includes("--no-proxy-header"),
  };
}

function pickerUrl(options: Options): URL {
  const url = new URL("/login/select", options.pickerOrigin);
  url.searchParams.set("client_id", options.clientId);
  url.searchParams.set("return_uri", options.returnUri);
  url.searchParams.set("state", options.state);
  return url;
}

async function fetchText(
  url: URL,
): Promise<{ response: Response; text: string }> {
  const response = await fetch(url, {
    headers: {
      accept: "text/html,application/javascript,text/css,*/*",
      "user-agent": "atmosphere-picker-smoke/1.0",
    },
  });
  const text = await response.text();
  return { response, text };
}

function assertStatus(response: Response, url: URL): void {
  if (!response.ok) {
    throw new Error(`${url} returned HTTP ${response.status}`);
  }
}

function assertContentType(
  response: Response,
  url: URL,
  expected: string,
): void {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes(expected)) {
    throw new Error(
      `${url} returned unexpected content-type ${contentType || "(missing)"}`,
    );
  }
}

function assertContains(text: string, value: string, label: string): void {
  if (!text.includes(value)) throw new Error(`${label} missing ${value}`);
}

function assertNotContains(text: string, value: string, label: string): void {
  if (text.includes(value)) {
    throw new Error(`${label} unexpectedly included ${value}`);
  }
}

const PICKER_SCRIPT = "/assets/login.js";

/**
 * Everything the picker loads. It carries its own styles, so the only thing
 * it may ask for is its script. Anything more would slow down every login.
 */
export function pickerScripts(html: string): string[] {
  if (/<link[^>]+rel="stylesheet"/.test(html)) {
    throw new Error("picker HTML unexpectedly needs a stylesheet");
  }
  const scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map(([, tag]) =>
    tag.match(/ src="([^"]+)"/)?.[1] ?? "(inline)"
  );
  if (
    scripts.length !== 1 ||
    new URL(scripts[0], "https://picker.invalid").pathname !== PICKER_SCRIPT
  ) {
    throw new Error(
      `picker HTML must load only ${PICKER_SCRIPT}, not ${scripts.join(", ")}`,
    );
  }
  return scripts;
}

/** The page may only run what it came with. */
export async function assertPickerPolicy(
  html: string,
  policy: string,
): Promise<void> {
  const styles = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(styles),
  );
  const hash = btoa(String.fromCharCode(...new Uint8Array(digest)));
  assertContains(policy, `style-src 'sha256-${hash}'`, "picker policy");
  assertContains(policy, "script-src 'self'", "picker policy");
  assertContains(policy, "frame-ancestors 'none'", "picker policy");
  assertNotContains(policy, "unsafe-", "picker policy");
}

export function assertPickerAssetHosting(
  response: Response,
  publicHosting: PublicHosting,
): void {
  const proxy = response.headers.get("x-atmosphere-appview-asset-proxy");
  if (publicHosting === "deno-deploy" && proxy !== "1") {
    throw new Error(
      `${response.url} did not include appview asset proxy header`,
    );
  }
  if (publicHosting === "railway" && proxy !== null) {
    throw new Error(
      `${response.url} unexpectedly used the appview asset proxy`,
    );
  }
}

async function fetchPickerHtml(options: Options): Promise<string> {
  const loginUrl = pickerUrl(options);

  const { response: pickerResponse, text: pickerHtml } = await fetchText(
    loginUrl,
  );
  assertStatus(pickerResponse, loginUrl);
  assertContentType(pickerResponse, loginUrl, "html");
  assertContains(pickerHtml, "Login with Atmosphere", "picker HTML");
  assertNotContains(
    pickerHtml,
    "Login with Atmosphere...",
    "picker HTML",
  );
  assertContains(pickerHtml, "data-handle-form", "picker handle form");
  assertContains(
    pickerHtml,
    ">Atmosphere Account</b>",
    "picker canonical app-profile name",
  );
  assertNotContains(
    pickerHtml,
    "/app-icon.svg",
    "picker canonical app-profile identity",
  );
  assertContains(pickerHtml, "error=access_denied", "picker cancel link");
  await assertPickerPolicy(
    pickerHtml,
    pickerResponse.headers.get("content-security-policy") ?? "",
  );
  return pickerHtml;
}

export async function main(): Promise<void> {
  const options = parseOptions();
  const pickerHtml = await fetchPickerHtml(options);
  console.log(`[smoke:picker-assets] picker ok on ${options.pickerOrigin}`);

  const hostSearchUrl = new URL(
    "/api/login/account-hosts",
    options.pickerOrigin,
  );
  hostSearchUrl.search = new URLSearchParams({
    client_id: options.clientId,
    q: "signup-smoke-no-matching-host",
    open: "1",
    invite: "1",
  }).toString();
  const hostSearchResponse = await fetch(hostSearchUrl, {
    redirect: "manual",
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  assertStatus(hostSearchResponse, hostSearchUrl);
  assertContentType(hostSearchResponse, hostSearchUrl, "application/json");
  const hostSearchPayload = await hostSearchResponse.json();
  if (!Array.isArray(hostSearchPayload.hosts) || hostSearchPayload.error) {
    throw new Error("picker signup search returned an unavailable directory");
  }
  console.log("[smoke:picker-assets] signup search ok on picker origin");

  const previewUrl = new URL(
    "/api/identity/preview?handle=",
    options.pickerOrigin,
  );
  const previewResponse = await fetch(previewUrl, {
    redirect: "manual",
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  assertStatus(previewResponse, previewUrl);
  assertContentType(previewResponse, previewUrl, "application/json");
  const previewPayload = await previewResponse.json();
  if (
    previewPayload.found !== false || previewPayload.reason !== "invalid_handle"
  ) {
    throw new Error("picker handle typeahead returned unexpected JSON");
  }
  console.log("[smoke:picker-assets] handle typeahead ok on picker origin");

  const scripts = pickerScripts(pickerHtml);
  for (const origin of options.assetOrigins) {
    for (const path of scripts) {
      const url = new URL(path, origin);
      const { response } = await fetchText(url);
      assertStatus(response, url);
      assertContentType(response, url, "javascript");
      if (options.requireProxyHeaders) {
        assertPickerAssetHosting(response, options.publicHosting);
      }
    }
    console.log(`[smoke:picker-assets] ok origin=${origin}`);
  }
}

if (import.meta.main) await main();
