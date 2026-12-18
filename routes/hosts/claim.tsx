import { define } from "../../utils.ts";
import Nav from "../../components/Nav.tsx";
import Footer from "../../components/Footer.tsx";
import { buildAccountMenuProps } from "../../lib/account-menu-props.ts";
import {
  accountHostKeyForEndpoint,
  getAccountHost,
} from "../../lib/account-hosts.ts";
import { proxyAppviewPageResponse } from "../../lib/appview-client.ts";
import { enforceDurableRateLimit } from "../../lib/rate-limit.ts";
import {
  HOST_MANAGEMENT_CAPABILITIES,
  oauthSigninUrl,
} from "../../lib/oauth-action.ts";

export const handler = define.handlers({
  async GET(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      (err) => appviewUnavailable(err),
    );
    if (proxied) return proxied;

    const limited = await enforceDurableRateLimit(ctx.req, {
      scope: "detected-host-claim-search",
      capacity: 20,
      refillMs: 60_000,
    });
    if (limited) return limited;

    const input = ctx.url.searchParams.get("domain")?.trim() ?? "";
    let error: string | null = null;
    let unknown = false;
    if (input) {
      const hostId = normalizeDetectedPdsDomain(input);
      if (!hostId) {
        error =
          "That doesn’t look like a web address. Try one like pds.example.com.";
      } else {
        const host = await getAccountHost(hostId).catch(() => null);
        if (host) {
          const search = new URLSearchParams({
            publish: "1",
            from: "detected",
          });
          return new Response(null, {
            status: 303,
            headers: {
              location: `/hosts/${
                encodeURIComponent(host.host)
              }/claim?${search}`,
            },
          });
        }
        error = ctx.state.user
          ? `We haven’t seen that host yet, and @${ctx.state.user.handle} doesn’t live on it. Check the address.`
          : "We haven’t seen that host yet. Check the address.";
        unknown = true;
      }
    }

    return ctx.render(
      <DetectedHostClaimPage
        account={buildAccountMenuProps(ctx.state)}
        input={input}
        error={error}
        addHref={unknown
          ? detectedHostClaimAuthorizationHref(ctx.url, !!ctx.state.user)
          : null}
      />,
      { status: error ? 404 : 200 },
    );
  },
});

export function normalizeDetectedPdsDomain(value: string): string | null {
  const raw = value.trim().toLowerCase();
  if (!raw || raw.length > 500) return null;
  try {
    const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || !url.hostname) return null;
    return accountHostKeyForEndpoint(url.origin) || null;
  } catch {
    return null;
  }
}

function DetectedHostClaimPage(
  { account, input, error, addHref }: {
    account: ReturnType<typeof buildAccountMenuProps>;
    input: string;
    error: string | null;
    /** Logging in with an account adds the host it lives on. */
    addHref: string | null;
  },
) {
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} active="hosts" />
        <main class="page page-screen" id="main-content">
          <article class="screen claim">
            <div class="screen-bar">
              <a href="/hosts" class="back">Hosts</a>
              <h1>Claim Your Host</h1>
            </div>
            <div class="screen-body">
              <p class="screen-intro">
                Run an account host? Look it up, prove that it’s yours, and
                correct what people see.
              </p>
              <form method="GET" action="/hosts/claim">
                <div class="list">
                  <div class={`cell cell-drop${error ? " cell-wrong" : ""}`}>
                    <label for="claim-domain">Host Domain</label>
                    <input
                      id="claim-domain"
                      type="text"
                      inputMode="url"
                      name="domain"
                      value={input}
                      placeholder="pds.example.com"
                      autoComplete="url"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellcheck={false}
                      required
                      aria-invalid={error ? "true" : undefined}
                      aria-describedby={error
                        ? "claim-domain-error claim-domain-note"
                        : "claim-domain-note"}
                    />
                  </div>
                </div>
                {error && (
                  <p
                    class="list-note cell-error"
                    id="claim-domain-error"
                    role="alert"
                  >
                    {error}
                  </p>
                )}
                <p class="list-note" id="claim-domain-note">
                  Use the server’s own address, not your handle.
                </p>
                <button type="submit" class="gel gel-block">Find Host</button>
              </form>
              {addHref && (
                <>
                  <h2 class="list-title">Sure It’s Right?</h2>
                  <div class="list">
                    <a class="cell cell-go" href={addHref}>
                      <span class="cell-main">
                        Log In to Add It
                        <small>Use an account that lives on that host.</small>
                      </span>
                    </a>
                  </div>
                </>
              )}
              <h2 class="list-title">Already in the Directory?</h2>
              <div class="list">
                <a class="cell cell-go" href="/hosts">
                  <span class="cell-main">Choose from All Hosts</span>
                </a>
              </div>
              <p class="list-note">
                Personal hosts stay out of the directory unless their owner
                lists them. Only an exact address finds one here.
              </p>
            </div>
          </article>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

export function detectedHostClaimAuthorizationHref(
  url: URL,
  loggedIn = false,
): string {
  const domain = url.searchParams.get("domain")?.trim();
  const href = oauthSigninUrl({
    next: `/hosts/claim${url.search}`,
    action: "host_claim",
    capabilities: HOST_MANAGEMENT_CAPABILITIES,
    name: domain || "an account host",
  });
  return loggedIn ? `${href}&choose=another` : href;
}

function appviewUnavailable(_err: unknown): Response {
  console.error("[appview] detected host claim proxy failed");
  return new Response("Host claiming is temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}
