// Islands use this, so it stays clear of anything that belongs on the server.
/** Whether we can send someone on to this address of ours afterwards. Not to
 * one that starts a login: a link could then choose the account for them. */
export function isSafeRelativePath(raw: string | null | undefined): boolean {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return false;
  if (raw.startsWith("/\\")) return false;
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code < 32 || code === 127) return false;
  }
  // "/.//elsewhere.example" starts with one slash, but tidies up into
  // "//elsewhere.example", which browsers read as another site.
  try {
    const base = "https://atmosphere.invalid";
    const url = new URL(raw, base);
    return url.origin === base && !url.pathname.startsWith("//") &&
      !/^\/oauth(\/|$)/.test(url.pathname);
  } catch {
    return false;
  }
}
