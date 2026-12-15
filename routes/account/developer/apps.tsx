import Nav from "../../../components/Nav.tsx";
import Footer from "../../../components/Footer.tsx";
import AtmosphereHandle from "../../../components/AtmosphereHandle.tsx";
import ConfirmedActionForm from "../../../islands/ConfirmedActionForm.tsx";

import { define } from "../../../utils.ts";
import { proxyAppviewPageResponse } from "../../../lib/appview-client.ts";
import { buildAccountMenuProps } from "../../../lib/account-menu-props.ts";
import {
  deleteLoginAppForOwner,
  getLoginAppProfileForOwner,
  listLoginAppsForOwner,
  listLoginPreferredHostChoicesForApp,
  listRecoverableLoginAppsForOwner,
  type LoginApp,
  loginAppDetailPath,
  LoginRequestError,
  registerLoginAppForOwner,
  splitAllowedReturnUris,
} from "../../../lib/atmosphere-login.ts";
import {
  readFormDataRequestWithLimit,
  rejectLargeRequest,
  RequestBodyTooLargeError,
} from "../../../lib/security.ts";
import { enforceDurableRateLimit } from "../../../lib/rate-limit.ts";
import { type AccountHost } from "../../../lib/account-hosts.ts";
import {
  type IdentityFields,
  saveDeveloperIdentity,
} from "../../../lib/developer-app-access.ts";
import { developerAuthorizationHref } from "../../../lib/oauth-entry-context.ts";
import {
  loginEnvironmentLabel,
  loginEnvironmentStatusLabel,
} from "../../../lib/login-environment-display.ts";

type LoginAppProfile = NonNullable<
  Awaited<ReturnType<typeof getLoginAppProfileForOwner>>
>;

interface DeveloperAppFormValues {
  clientId: string;
  allowedReturnUris: string;
  preferredAccountHost: string;
}

interface DeveloperAppsPageProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  handle: string;
  profile: LoginAppProfile;
  apps: LoginApp[];
  preferredHosts: AccountHost[];
  values: DeveloperAppFormValues;
  error: string | null;
  saved: boolean;
  identitySaved?: boolean;
  deleted?: boolean;
}

interface DeveloperAccessRecoveryProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  handle: string;

  orphanApps?: LoginApp[];
  deleted?: boolean;
}

const MAX_DEVELOPER_APP_FORM_BYTES = 32_768;

export const handler = define.handlers({
  async GET(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      () => appviewUnavailable(),
    );
    if (proxied) return proxied;

    const user = ctx.state.user;
    if (!user) return redirectToSignin(ctx.url);

    let profile: LoginAppProfile | null;
    try {
      profile = await getLoginAppProfileForOwner(user.did);
      if (!profile) {
        const orphanApps = await listRecoverableLoginAppsForOwner(user.did);
        if (orphanApps.length) {
          return ctx.render(
            <DeveloperAccessRecovery
              account={buildAccountMenuProps(ctx.state)}
              handle={user.handle}
              orphanApps={orphanApps}
              deleted={ctx.url.searchParams.get("deleted") === "1"}
            />,
          );
        }
      }
      if (!profile || ctx.url.searchParams.get("identity") === "edit") {
        return ctx.render(
          <LoginIdentityEditor
            account={buildAccountMenuProps(ctx.state)}
            handle={user.handle}
            profile={profile}
            deleted={ctx.url.searchParams.get("deleted") === "1"}
          />,
        );
      }
    } catch {
      return appviewUnavailable();
    }
    let apps: LoginApp[];
    try {
      apps = await listLoginAppsForOwner(user.did, profile);
    } catch {
      return appviewUnavailable();
    }
    let preferredHosts: AccountHost[];
    try {
      preferredHosts = await loadPreferredHostChoices(user.did, profile);
    } catch {
      return appviewUnavailable();
    }
    return ctx.render(
      <DeveloperAppsPage
        account={buildAccountMenuProps(ctx.state)}
        handle={user.handle}
        profile={profile}
        apps={apps}
        preferredHosts={preferredHosts}
        values={emptyValues()}
        error={null}
        saved={ctx.url.searchParams.get("saved") === "1"}
        identitySaved={ctx.url.searchParams.get("identity") === "saved"}
        deleted={ctx.url.searchParams.get("deleted") === "1"}
      />,
    );
  },

  async POST(ctx) {
    const proxied = await proxyAppviewPageResponse(ctx.url, ctx.req).catch(
      () => appviewUnavailable(),
    );
    if (proxied) return proxied;

    const user = ctx.state.user;
    if (!user) return redirectToSignin(ctx.url);

    const limited = await enforceDurableRateLimit(ctx.req, {
      scope: "developer-app-registration",
      capacity: 12,
      refillMs: 60_000,
    });
    if (limited) return limited;
    const large = rejectLargeRequest(ctx.req, MAX_DEVELOPER_APP_FORM_BYTES);
    if (large) return large;

    let form: FormData | null;
    try {
      form = await readFormDataRequestWithLimit(
        ctx.req,
        MAX_DEVELOPER_APP_FORM_BYTES,
      );
    } catch (error) {
      return new Response(
        error instanceof RequestBodyTooLargeError
          ? "request body too large"
          : "invalid login environment form",
        { status: error instanceof RequestBodyTooLargeError ? 413 : 400 },
      );
    }
    if (formText(form, "action") === "delete-orphan") {
      const clientId = formText(form, "client_id");
      const confirmedClientId = formText(form, "confirm_client_id");
      if (!clientId || confirmedClientId !== clientId) {
        return recoveryActionError(
          "Reload this login environment before deleting it.",
          409,
        );
      }
      let removed: boolean;
      try {
        removed = await deleteLoginAppForOwner(user.did, clientId);
      } catch {
        return appviewUnavailable();
      }
      if (!removed) {
        return recoveryActionError("Login environment not found.", 404);
      }
      return new Response(null, {
        status: 303,
        headers: {
          location:
            "/account/developer/apps?deleted=1#unlinked-login-environments",
        },
      });
    }

    let profile: LoginAppProfile | null;
    try {
      profile = await getLoginAppProfileForOwner(user.did);
    } catch {
      return appviewUnavailable();
    }
    if (formText(form, "action") === "identity") {
      const fields = {
        owner: formText(form, "owner"),
        version: formText(form, "identity_version"),
        name: formText(form, "name"),
        homepage: formText(form, "homepage"),
        logo: formText(form, "logo"),
      };
      try {
        await saveDeveloperIdentity(user.did, fields);
        return new Response(null, {
          status: 303,
          headers: {
            location: "/account/developer/apps?identity=saved",
            "cache-control": "no-store",
          },
        });
      } catch (error) {
        if (!(error instanceof LoginRequestError)) return appviewUnavailable();
        if (error.status === 409) {
          return recoveryActionError(error.message, 409);
        }
        return ctx.render(
          <LoginIdentityEditor
            account={buildAccountMenuProps(ctx.state)}
            handle={user.handle}
            profile={profile}
            fields={fields}
            error={error.message}
          />,
          { status: error.status },
        );
      }
    }
    if (!profile) {
      return recoveryActionError("Set up your login identity first.", 409);
    }
    if (
      formText(form, "owner") !== user.did ||
      formText(form, "identity_version") !== String(profile.updatedAt)
    ) {
      return recoveryActionError(
        "The managing account or login identity changed. Reload your developer settings before adding a client.",
        409,
      );
    }
    const values = valuesFromForm(form);
    try {
      await registerLoginAppForOwner(user.did, {
        clientId: values.clientId,
        allowedReturnUris: splitAllowedReturnUris(values.allowedReturnUris),
        preferredAccountHost: values.preferredAccountHost,
      });
      return new Response(null, {
        status: 303,
        headers: {
          location: "/account/developer/apps?saved=1#login-environments",
        },
      });
    } catch (error) {
      let apps: LoginApp[];
      try {
        apps = await listLoginAppsForOwner(user.did);
      } catch {
        return appviewUnavailable();
      }
      let preferredHosts: AccountHost[];
      try {
        preferredHosts = await loadPreferredHostChoices(user.did);
      } catch {
        return appviewUnavailable();
      }
      const status = error instanceof LoginRequestError ? error.status : 400;
      return ctx.render(
        <DeveloperAppsPage
          account={buildAccountMenuProps(ctx.state)}
          handle={user.handle}
          profile={profile}
          apps={apps}
          preferredHosts={preferredHosts}
          values={values}
          error={safeRegistrationError(error)}
          saved={false}
        />,
        { status },
      );
    }
  },
});

function appviewUnavailable(): Response {
  console.error("[appview] developer settings unavailable");
  return new Response("Developer settings are temporarily unavailable.", {
    status: 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}

export function DeveloperAppsPage(
  {
    account,
    handle,
    profile,
    apps,
    preferredHosts,
    values,
    error,
    saved,
    identitySaved,
    deleted = false,
  }: DeveloperAppsPageProps,
) {
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main
          id="main-content"
          class="account-home-section account-dashboard-section"
        >
          <div class="container account-dashboard-container">
            <a
              href="/account"
              class="account-dashboard-text-link"
            >
              <span aria-hidden="true">←</span> Back
            </a>

            <header class="glass account-dashboard-hero account-developer-hero">
              <AppProfileMark profile={profile} large />
              <div>
                <p class="text-eyebrow">Developer settings</p>
                <h1 class="text-section">Login with Atmosphere</h1>
                <p class="text-body mt-2">
                  Configure client IDs and exact return URLs for{" "}
                  {profile.name}. All environments share one login identity.
                </p>
              </div>
            </header>

            <div class="account-developer-grid">
              <form
                method="post"
                class="glass account-developer-form"
                data-submit-once="true"
              >
                <input type="hidden" name="owner" value={profile.did} />
                <input
                  type="hidden"
                  name="identity_version"
                  value={profile.updatedAt}
                />
                <div class="account-dashboard-section-head account-developer-form-head">
                  <div>
                    <p class="text-eyebrow">Add environment</p>
                    <h2>New login environment</h2>
                    <p>
                      Add a client ID for web, staging, or a native app using
                      verified HTTPS app links.
                    </p>
                  </div>
                </div>

                {identitySaved && (
                  <p
                    role="status"
                    class="profile-form-status profile-form-status--ok"
                  >
                    Login identity saved.
                  </p>
                )}
                {saved && (
                  <p class="profile-form-status profile-form-status--ok">
                    Login environment added.
                  </p>
                )}
                {error && (
                  <p
                    role="alert"
                    class="profile-form-status profile-form-status--error"
                  >
                    {error}
                  </p>
                )}

                <label class="profile-form-field">
                  <span class="profile-form-label">Client ID</span>
                  <input
                    class="profile-form-input"
                    type="url"
                    name="client_id"
                    value={values.clientId}
                    placeholder="https://app.example.com/oauth/client-metadata.json"
                    autocomplete="off"
                    required
                  />
                  <span class="profile-form-hint">
                    Use HTTPS in production. Loopback HTTP is accepted only for
                    local development; custom app schemes are not accepted.
                  </span>
                </label>

                <label class="profile-form-field">
                  <span class="profile-form-label">Exact return URLs</span>
                  <textarea
                    class="profile-form-input account-developer-textarea"
                    name="allowed_return_uris"
                    rows={5}
                    placeholder={`https://app.example.com/auth/atmosphere/selected\nhttps://app.example.com/oauth/callback`}
                    required
                  >
                    {values.allowedReturnUris}
                  </textarea>
                  <span class="profile-form-hint">
                    One per line. Scheme, host, port, path, and query must match
                    exactly.
                  </span>
                </label>

                <PreferredHostField
                  hosts={preferredHosts}
                  value={values.preferredAccountHost}
                />

                <div class="account-developer-form-actions">
                  <button
                    type="submit"
                    class="profile-form-button-primary"
                    data-pending-label="Adding environment…"
                  >
                    <span data-submit-once-label>Add environment</span>
                  </button>
                  <a
                    href="/docs/atmosphere-login#register-app"
                    class="profile-form-button-secondary profile-form-button-secondary--lg"
                  >
                    Read the rules
                  </a>
                </div>
              </form>

              <aside class="account-developer-side">
                <AppProfileIdentity profile={profile} handle={handle} />
              </aside>
            </div>

            <section id="login-environments" class="account-developer-list">
              <div class="account-dashboard-section-head">
                <div>
                  <p class="text-eyebrow">{profile.name}</p>
                  <h2>Login environments</h2>
                  <p>
                    Each client ID has its own exact return URL allow-list and
                    review status.
                  </p>
                </div>
                <span class="account-home-pill">
                  {countLabel(apps.length, "environment")}
                </span>
              </div>
              {deleted && (
                <p class="profile-form-status profile-form-status--ok">
                  Login environment deleted.
                </p>
              )}
              {apps.length === 0
                ? (
                  <div class="glass account-dashboard-empty">
                    <h3>No login environments yet</h3>
                    <p>
                      Add one when this app is ready to use the shared login
                      picker.
                    </p>
                  </div>
                )
                : (
                  <div class="account-developer-app-grid">
                    {apps.map((app) => (
                      <LoginEnvironmentCard key={app.clientId} app={app} />
                    ))}
                  </div>
                )}
            </section>
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

export function DeveloperAccessRecovery(
  {
    account,
    handle,

    orphanApps = [],
    deleted = false,
  }: DeveloperAccessRecoveryProps,
) {
  const heading = "These login environments are unlinked";
  const message =
    "We could not verify the original identity for these client IDs. Contact support to restore access, or remove unused environments before setting up a new identity.";
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main
          id="main-content"
          class="account-home-section account-dashboard-section"
        >
          <div class="container account-dashboard-container">
            <a
              href="/account"
              class="account-dashboard-text-link"
            >
              <span aria-hidden="true">←</span> Back
            </a>
            <div class="glass account-dashboard-empty account-dashboard-empty--visual account-developer-recovery">
              <div class="account-dashboard-hero-mark" aria-hidden="true">
                <img src="/union.svg" alt="" width="36" height="36" />
              </div>
              <div>
                <p class="text-eyebrow">Developer settings</p>
                <h1 class="text-section">{heading}</h1>
                <p>{message}</p>
                <p class="profile-form-hint">
                  Signed in as <AtmosphereHandle handle={handle} />
                </p>
              </div>
              <div class="account-dashboard-empty-actions">
                <a
                  href="/account"
                  class="profile-form-button-primary"
                >
                  Back to account
                </a>
                <form method="post" action="/oauth/add-account">
                  <input
                    type="hidden"
                    name="next"
                    value="/account/developer/apps"
                  />
                  <input type="hidden" name="action" value="developer" />
                  <input type="hidden" name="capability" value="identity" />
                  <button
                    type="submit"
                    class="profile-form-button-secondary profile-form-button-secondary--lg"
                  >
                    Use another account
                  </button>
                </form>
              </div>
            </div>
            {(orphanApps.length > 0 || deleted) && (
              <section
                id="unlinked-login-environments"
                class="glass account-developer-orphan-list"
              >
                <div class="account-dashboard-section-head">
                  <div>
                    <p class="text-eyebrow">Cleanup</p>
                    <h2>Unlinked login environments</h2>
                    <p>
                      Removing an environment also removes its saved
                      connections.
                    </p>
                  </div>
                  <span class="account-home-pill">
                    {countLabel(orphanApps.length, "environment")}
                  </span>
                </div>
                {deleted && (
                  <p class="profile-form-status profile-form-status--ok">
                    Login environment deleted.
                  </p>
                )}
                {orphanApps.length > 0 && (
                  <div class="account-developer-app-grid">
                    {orphanApps.map((app) => (
                      <article
                        key={app.clientId}
                        class="account-developer-app-card account-developer-orphan-card"
                      >
                        <div class="account-developer-app-top">
                          <span
                            class="account-developer-environment-mark"
                            aria-hidden="true"
                          >
                            {"</>"}
                          </span>
                          <div>
                            <p class="text-eyebrow">Environment</p>
                            <h3>{loginEnvironmentLabel(app.clientId)}</h3>
                          </div>
                          <span class="login-picker-status is-blocked">
                            Unavailable
                          </span>
                        </div>
                        <dl class="account-developer-app-details">
                          <div>
                            <dt>Client ID</dt>
                            <dd>{app.clientId}</dd>
                          </div>
                        </dl>
                        <ConfirmedActionForm
                          action="/account/developer/apps"
                          fields={{
                            action: "delete-orphan",
                            client_id: app.clientId,
                            confirm_client_id: app.clientId,
                          }}
                          label="Delete environment"
                          confirmation={`Delete ${
                            loginEnvironmentLabel(app.clientId)
                          }? This client ID will stop working with the Login with Atmosphere picker.`}
                          buttonClass="profile-form-button-danger"
                        />
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

function AppProfileIdentity(
  { profile, handle }: { profile: LoginAppProfile; handle: string },
) {
  return (
    <section class="glass account-developer-state-card">
      <p class="text-eyebrow">Login identity</p>
      <div class="account-developer-profile-identity">
        <AppProfileMark profile={profile} />
        <div>
          <h2>{profile.name}</h2>
          <p>{displayUrl(profile.homepage)}</p>
        </div>
      </div>
      <p class="account-developer-review-copy">
        The picker uses this name, homepage, and logo for every environment. You
        can update them here.
      </p>
      <dl class="account-developer-app-details">
        <div>
          <dt>Managing account</dt>
          <dd>
            <AtmosphereHandle handle={handle} />
          </dd>
        </div>
      </dl>
      <a
        href="/account/developer/apps?identity=edit"
        class="account-dashboard-text-link"
      >
        Edit login identity
      </a>
    </section>
  );
}

function AppProfileMark(
  { profile, large = false }: { profile: LoginAppProfile; large?: boolean },
) {
  return (
    <span
      class={`login-picker-app-mark${
        large ? " account-developer-hero-app-mark" : ""
      }`}
      aria-hidden="true"
    >
      {profile.logoUri
        ? <img src={profile.logoUri} alt="" loading="lazy" decoding="async" />
        : <span>{profile.name.slice(0, 1).toUpperCase()}</span>}
    </span>
  );
}

export function PreferredHostField(
  { hosts, value }: { hosts: AccountHost[]; value: string },
) {
  if (hosts.length === 0 && !value) return null;
  const valueUnavailable = Boolean(
    value && !hosts.some((host) => host.host === value),
  );
  return (
    <label class="profile-form-field">
      <span class="profile-form-label">Preferred account host</span>
      <select
        class="profile-form-input"
        name="preferred_account_host"
        value={value}
      >
        <option value="">No preferred host</option>
        {valueUnavailable && (
          <option value={value}>{value} (no longer available)</option>
        )}
        {hosts.map((host) => (
          <option value={host.host} key={host.host}>
            {host.displayName} ({host.host})
          </option>
        ))}
      </select>
      <span class="profile-form-hint">
        Optional. Recommend a verified, joinable host owned by this app account
        or connected to this app. People can still choose another host.
      </span>
    </label>
  );
}

function LoginEnvironmentCard({ app }: { app: LoginApp }) {
  return (
    <article class="glass account-developer-app-card">
      <div class="account-developer-app-top">
        <span class="account-developer-environment-mark" aria-hidden="true">
          {"</>"}
        </span>
        <div>
          <p class="text-eyebrow">Environment</p>
          <h3>{loginEnvironmentLabel(app.clientId)}</h3>
        </div>
        <span class={`login-picker-status is-${app.status}`}>
          {loginEnvironmentStatusLabel(app.status)}
        </span>
      </div>
      {app.reviewStatus === "requested" && (
        <p class="account-developer-review-mini">Trusted review requested</p>
      )}
      {app.reviewStatus === "rejected" && (
        <p class="account-developer-review-mini account-developer-review-mini--warn">
          Trusted review needs changes
        </p>
      )}
      <dl class="account-developer-app-details">
        <div>
          <dt>Client ID</dt>
          <dd>{app.clientId}</dd>
        </div>
        <div>
          <dt>Exact return URLs</dt>
          <dd>
            <ul>
              {app.allowedReturnUris.map((uri) => <li key={uri}>{uri}</li>)}
            </ul>
          </dd>
        </div>
        {app.preferredAccountHost && (
          <div>
            <dt>Preferred account host</dt>
            <dd>{app.preferredAccountHost}</dd>
          </div>
        )}
      </dl>
      <a
        href={loginAppDetailPath(app.clientId)}
        class="account-dashboard-text-link"
      >
        Manage environment
      </a>
    </article>
  );
}

export function LoginIdentityEditor(
  { account, handle, profile, fields, error, deleted = false }: {
    account: DeveloperAppsPageProps["account"];
    handle: string;
    profile: LoginAppProfile | null;
    fields?: IdentityFields;
    error?: string;
    deleted?: boolean;
  },
) {
  const editing = Boolean(profile);
  const back = editing ? "/account/developer/apps" : "/account";
  const unavailable = profile && profile.loginAvailability !== "available";
  return (
    <div id="page-top">
      <div class="content-layer">
        <Nav account={account} />
        <main
          id="main-content"
          class="account-home-section account-dashboard-section"
        >
          <div class="container account-dashboard-container">
            <a href={back} class="account-dashboard-text-link">← Back</a>
            <div class="account-developer-grid">
              <form
                method="post"
                action="/account/developer/apps"
                class="glass account-developer-form"
                data-submit-once="true"
              >
                <input type="hidden" name="action" value="identity" />
                <input type="hidden" name="owner" value={account.user?.did} />
                <input
                  type="hidden"
                  name="identity_version"
                  value={fields?.version ?? profile?.updatedAt ?? ""}
                />
                <div class="account-dashboard-section-head account-developer-form-head">
                  <div>
                    <p class="text-eyebrow">Login with Atmosphere</p>
                    <h1 class="text-section">
                      {editing ? "Edit login identity" : "Set up login"}
                    </h1>
                    <p>
                      People see this name, website and logo when choosing an
                      account for your app.
                    </p>
                  </div>
                </div>
                {deleted && <p role="status">Login environment deleted.</p>}
                {error && (
                  <p
                    class="profile-form-status profile-form-status--error"
                    role="alert"
                  >
                    {error}
                  </p>
                )}
                {unavailable && (
                  <p role="status">
                    This identity is unavailable for login. Contact support to
                    resolve the restriction.
                  </p>
                )}
                <label class="profile-form-field">
                  <span class="profile-form-label">App name</span>
                  <input
                    class="profile-form-input"
                    name="name"
                    value={fields?.name ?? profile?.name ?? ""}
                    required
                    maxLength={80}
                    disabled={!!unavailable}
                  />
                </label>
                <label class="profile-form-field">
                  <span class="profile-form-label">Homepage (optional)</span>
                  <input
                    class="profile-form-input"
                    type="url"
                    name="homepage"
                    value={fields?.homepage ?? profile?.homepage ?? ""}
                    placeholder="https://app.example.com"
                    autoComplete="url"
                    maxLength={2048}
                    disabled={!!unavailable}
                  />
                </label>
                <label class="profile-form-field">
                  <span class="profile-form-label">Logo URL (optional)</span>
                  <input
                    class="profile-form-input"
                    type="url"
                    name="logo"
                    value={fields?.logo ?? profile?.logoUri ?? ""}
                    placeholder="https://app.example.com/icon.png"
                    maxLength={2048}
                    disabled={!!unavailable}
                  />
                  <span class="profile-form-hint">
                    Trust review requires an HTTPS homepage and logo.
                    {editing &&
                      " Changes to this identity will reset trust review for every environment."}
                  </span>
                </label>
                {!unavailable && (
                  <div class="profile-form-actions">
                    <button
                      class="profile-form-button-primary"
                      type="submit"
                      data-pending-label="Saving…"
                    >
                      {editing ? "Save identity" : "Continue to client setup"}
                    </button>
                  </div>
                )}
              </form>
              <aside class="account-developer-side">
                <section class="glass account-developer-state-card">
                  <p class="text-eyebrow">Managing account</p>
                  <h2>
                    <AtmosphereHandle handle={handle} />
                  </h2>
                  <p class="account-developer-review-copy">
                    This account manages one login identity across all its
                    environments. No public app listing is required.
                  </p>
                  <p class="account-developer-review-copy">
                    {editing
                      ? "Changing the name, homepage or logo resets trust review for every environment."
                      : "Next, add a client ID and the exact URLs where people can return after choosing an account."}
                  </p>
                  <a
                    href="/docs/atmosphere-login#register-app"
                    class="account-dashboard-text-link"
                  >
                    Read the integration guide
                  </a>
                </section>
              </aside>
            </div>
          </div>
        </main>
        <Footer variant="compact" />
      </div>
    </div>
  );
}

function redirectToSignin(url: URL): Response {
  return new Response(null, {
    status: 303,
    headers: { location: developerAuthorizationHref(url) },
  });
}

function recoveryActionError(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}

function emptyValues(): DeveloperAppFormValues {
  return {
    clientId: "",
    allowedReturnUris: "",
    preferredAccountHost: "",
  };
}

function valuesFromForm(form: FormData | null): DeveloperAppFormValues {
  return {
    clientId: formText(form, "client_id"),
    allowedReturnUris: formText(form, "allowed_return_uris"),
    preferredAccountHost: formText(form, "preferred_account_host"),
  };
}

async function loadPreferredHostChoices(
  ownerDid: string,
  profile?: LoginAppProfile,
): Promise<AccountHost[]> {
  return await listLoginPreferredHostChoicesForApp(ownerDid, profile);
}

function safeRegistrationError(error: unknown): string {
  return error instanceof LoginRequestError
    ? error.message
    : "The login environment could not be saved. Please try again.";
}

function formText(form: FormData | null, key: string): string {
  const value = form?.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function displayUrl(value: string | null): string {
  if (!value) return "No homepage";
  try {
    return new URL(value).hostname;
  } catch {
    return value;
  }
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
