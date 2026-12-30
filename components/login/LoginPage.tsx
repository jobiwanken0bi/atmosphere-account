/**
 * The page around every login screen apps send people to. It's a whole document
 * of its own, not the site's: one small script, nothing from other pages, and
 * no code allowed to run except ours.
 */
import type { ComponentChildren, VNode } from "preact";
import { renderToString } from "preact-render-to-string";
import { asset } from "fresh/runtime";
import { IS_DEV, siteOrigin } from "../../lib/env.ts";
import { staticPreview } from "../../lib/social-previews.ts";
import { LOGIN_STYLES } from "./styles.ts";

let stylesHash: Promise<string> | undefined;

/** Only these styles and our own scripts. A page that asks for an account is
 * the last place to let anything else in. */
async function contentSecurityPolicy(): Promise<string> {
  stylesHash ??= crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(LOGIN_STYLES),
  ).then((digest) => btoa(String.fromCharCode(...new Uint8Array(digest))));
  return [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    `img-src 'self' https: data:${IS_DEV ? " http:" : ""}`,
    `style-src 'sha256-${await stylesHash}'`,
    "script-src 'self'",
    "connect-src 'self'",
  ].join("; ");
}

/** A finished response, from any route. */
export async function renderLoginPage(
  page: VNode,
  init: { status?: number; headers?: HeadersInit } = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-store");
  headers.set("content-security-policy", await contentSecurityPolicy());
  headers.set("referrer-policy", "no-referrer");
  headers.set("x-robots-tag", "noindex, nofollow");
  return new Response(`<!DOCTYPE html>${renderToString(page)}`, {
    status: init.status ?? 200,
    headers,
  });
}

// Written out in full, because Preact leaves off anything that's false.
/** For names and addresses, which mean something else once translated. */
export const VERBATIM: object = { translate: "no" };
export const NO_SPELLCHECK: object = { spellcheck: "false" };

export function AtmosphereMark() {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
      <path
        fill-rule="evenodd"
        clip-rule="evenodd"
        d="M22.383 16A6.383 6.383 0 1 0 21.328 19.515A5.915 5.915 0 0 0 32 16A6.42 6.42 0 0 0 29.046 10.596A6.42 6.42 0 0 0 21.404 2.954A6.42 6.42 0 0 0 10.596 2.954A6.42 6.42 0 0 0 2.954 10.596A6.42 6.42 0 0 0 2.954 21.404A6.42 6.42 0 0 0 10.596 29.046A6.42 6.42 0 0 0 21.793 28.347A1.106 1.106 0 0 0 19.797 27.393A4.207 4.207 0 0 1 12.153 27.283A1.106 1.106 0 0 0 10.742 26.699A4.207 4.207 0 0 1 5.301 21.258A1.106 1.106 0 0 0 4.717 19.847A4.207 4.207 0 0 1 4.717 12.153A1.106 1.106 0 0 0 5.301 10.742A4.207 4.207 0 0 1 10.742 5.301A1.106 1.106 0 0 0 12.153 4.717A4.207 4.207 0 0 1 19.847 4.717A1.106 1.106 0 0 0 21.258 5.301A4.207 4.207 0 0 1 26.699 10.742A1.106 1.106 0 0 0 27.283 12.153A4.207 4.207 0 0 1 29.787 16A3.702 3.702 0 0 1 22.383 16ZM20.17 16A4.17 4.17 0 1 1 11.83 16A4.17 4.17 0 1 1 20.17 16Z"
      />
    </svg>
  );
}

export function Chevron() {
  return (
    <svg
      class="go"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="m6 3.5 4.5 4.5L6 12.5" />
    </svg>
  );
}

/** Leads somewhere else, in a new tab. */
export function Outward() {
  return (
    <svg
      class="go"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="m5 11 6-6M6 5h5v5" />
    </svg>
  );
}

/** Where an account lives, before we know which host that is. */
export function Home() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M4 11 12 4l8 7M6 9.5V19a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5M10 20v-5h4v5" />
    </svg>
  );
}

/** A picture over the first letter of a name, which shows if it can't load. */
export function Picture(
  { kind, name, src, spares, size, lazy = false }: {
    kind: "face" | "icon" | "logo";
    name: string;
    src?: string | null;
    /** More to try, one after another. */
    spares?: string[];
    size: number;
    lazy?: boolean;
  },
) {
  return (
    <span class={kind} aria-hidden="true">
      <span>{[...name][0]?.toUpperCase()}</span>
      {src && (
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          loading={lazy ? "lazy" : undefined}
          decoding="async"
          referrerpolicy="no-referrer"
          data-spares={spares?.join(" ") ?? ""}
        />
      )}
    </span>
  );
}

export default function LoginPage(
  { title, cancelHref, picturesFrom, goTo, children }: {
    /** For the browser's tab, before "Login with Atmosphere". */
    title?: string;
    /** Back to the app, without choosing anyone. */
    cancelHref?: string | null;
    /** Somewhere else this page's pictures come from. */
    picturesFrom?: string;
    /** Moves on here by itself. */
    goTo?: string;
    children: ComponentChildren;
  },
) {
  const product = "Login with Atmosphere";
  const preview = staticPreview("login");
  return (
    <html lang="en" dir="ltr">
      <head>
        <meta charset="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <meta name="color-scheme" content="light dark" />
        <meta
          name="theme-color"
          content="#ffffff"
          media="(prefers-color-scheme: light)"
        />
        <meta
          name="theme-color"
          content="#16181d"
          media="(prefers-color-scheme: dark)"
        />
        <title>{title ? `${title} · ${product}` : product}</title>
        <meta name="robots" content="noindex, nofollow" />
        {goTo && <meta http-equiv="refresh" content={`0;url=${goTo}`} />}
        <meta property="og:title" content={product} />
        <meta
          property="og:image"
          content={new URL(asset(preview.path), siteOrigin()).href}
        />
        <meta name="twitter:card" content="summary_large_image" />
        {picturesFrom && <link rel="preconnect" href={picturesFrom} />}
        <link rel="icon" href={asset("/favicon.ico")} sizes="any" />
        <style
          // deno-lint-ignore react-no-danger
          dangerouslySetInnerHTML={{ __html: LOGIN_STYLES }}
        />
        <script type="module" src={asset("/assets/login.js")} />
      </head>
      <body>
        <main class="card">
          <div class="bar">
            <AtmosphereMark />
            <span>{product}</span>
            {cancelHref && (
              <a class="text" href={cancelHref} rel="nofollow">Cancel</a>
            )}
          </div>
          <div class="body">{children}</div>
        </main>
        <footer class="foot">
          <a class="text" href={siteOrigin()} target="_blank" rel="noopener">
            About Atmosphere<span class="sr">(opens in a new tab)</span>
          </a>
          <a
            class="text"
            href={`${siteOrigin()}/privacy`}
            target="_blank"
            rel="noopener"
          >
            Privacy<span class="sr">(opens in a new tab)</span>
          </a>
        </footer>
      </body>
    </html>
  );
}

export interface LoginMessage {
  title: string;
  message: string;
  /** Somewhere that helps. */
  action?: { href: string; label: string };
  /** The page before this one was the app, so offer to go back to it. */
  goBack?: boolean;
  /** What only the app's developer can put right. */
  developerNote?: string;
}

/** When there's nothing to choose. */
export function LoginMessagePage(
  { title, message, action, goBack, developerNote }: LoginMessage,
) {
  return (
    <LoginPage title={title}>
      <header class="head">
        <h1>{title}</h1>
        <p class="to">{message}</p>
      </header>
      {action && <a class="main" href={action.href}>{action.label}</a>}
      {
        /* The script shows it, if there's somewhere to go back to. */
        goBack && (
          <button type="button" class="main" data-go-back hidden>
            Go Back
          </button>
        )
      }
      {developerNote && (
        <p class="fine">
          For the app’s developer: {developerNote}.{" "}
          <a href={`${siteOrigin()}/docs/troubleshooting#picker-errors`}>
            How to Fix It
          </a>
        </p>
      )}
    </LoginPage>
  );
}

/** Says what went wrong, in a page that looks like the one they were on. */
export function loginMessageResponse(
  message: LoginMessage,
  status: number,
  headers?: HeadersInit,
): Promise<Response> {
  return renderLoginPage(<LoginMessagePage {...message} />, {
    status,
    headers,
  });
}

/** For a link that's old, half there, or from another browser. */
export const EXPIRED_LOGIN: LoginMessage = {
  title: "This Login Has Expired",
  message: "Go back to the app and log in again.",
};

/** For when it's us. The same address may well work in a moment. */
export function unavailableLogin(url?: URL): LoginMessage {
  return {
    title: "Login Isn’t Available Right Now",
    message: "This is on our side. Try again in a moment.",
    action: url && { href: `${url.pathname}${url.search}`, label: "Try Again" },
  };
}

export function tooManyLogins(url?: URL): LoginMessage {
  return {
    title: "Too Many Attempts",
    message: "Wait a minute, then try again.",
    action: url && { href: `${url.pathname}${url.search}`, label: "Try Again" },
  };
}

/**
 * Sends a form on to someone's host. A form can't be redirected to another
 * site under this page's own rules, so when no script could do it, the page
 * moves on by itself, with a button in case it doesn't.
 */
export function loginHandoffResponse(
  destination: string,
  headers?: HeadersInit,
): Promise<Response> {
  return renderLoginPage(
    <LoginHandoffPage destination={destination} />,
    { headers },
  );
}

function LoginHandoffPage({ destination }: { destination: string }) {
  return (
    <LoginPage title="Opening Your Host" goTo={destination}>
      <header class="head">
        <h1>Opening Your Host…</h1>
        <p class="to">You’ll log in there, then come straight back.</p>
      </header>
      <a class="main" href={destination} rel="nofollow">Continue</a>
    </LoginPage>
  );
}
