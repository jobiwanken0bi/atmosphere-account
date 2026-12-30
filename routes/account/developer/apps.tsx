import type { ComponentChildren } from "preact";
import SkyScreen from "../../../components/SkyScreen.tsx";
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
import {
  checkProxyAwareRateLimit,
  enforceDurableRateLimit,
} from "../../../lib/rate-limit.ts";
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
    const limited = await limitDeveloperPages(ctx.req, user.did);
    if (limited) return limited;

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
      account: user.did,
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
      } catch (error) {
        if (error instanceof LoginRequestError) {
          return recoveryActionError(error.message, error.status);
        }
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

/** Opening one reads a lot, and can ask the app's own website too. */
export async function limitDeveloperPages(
  req: Request,
  account: string,
): Promise<Response | null> {
  const limited = await checkProxyAwareRateLimit(req, {
    scope: "developer-pages",
    account,
    capacity: 60,
    refillMs: 60_000,
  });
  return limited.ok ? null : new Response(
    "You’ve opened this a lot in the last minute. Wait a moment, then try again.",
    {
      status: 429,
      headers: {
        "cache-control": "no-store",
        "content-type": "text/plain; charset=utf-8",
        "retry-after": String(limited.retryAfter),
      },
    },
  );
}

/** Every developer page is one screen with the way back on its left. */
export function DeveloperScreen(
  { account, back, backLabel, action, children }: {
    account: ReturnType<typeof buildAccountMenuProps>;
    back: string;
    backLabel: string;
    action?: ComponentChildren;
    children: ComponentChildren;
  },
) {
  return (
    <SkyScreen
      account={account}
      back={{ href: back, text: backLabel }}
      actions={action}
      class="acct-developer"
    >
      <div class="screen-body">{children}</div>
    </SkyScreen>
  );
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
  const form = (
    <AddEnvironmentForm
      profile={profile}
      preferredHosts={preferredHosts}
      values={values}
    />
  );
  return (
    <DeveloperScreen
      account={account}
      back="/account"
      backLabel="Manage"
      action={
        <a
          href="/account/developer/apps?identity=edit"
          class="gel gel-silver gel-sm"
          aria-label="Edit Login Identity"
        >
          Edit
        </a>
      }
    >
      {identitySaved && (
        <p role="status" class="notice notice-good">Login identity saved.</p>
      )}
      {saved && (
        <p role="status" class="notice notice-good">
          Login environment added.
        </p>
      )}
      {deleted && (
        <p role="status" class="notice notice-good">
          Login environment deleted.
        </p>
      )}
      {error && <p role="alert" class="notice notice-bad">{error}</p>}

      <header class="product">
        <AppProfileMark profile={profile} size="5.2rem" />
        <div>
          <h1>{profile.name}</h1>
          <p class="product-domain">{displayUrl(profile.homepage)}</p>
          <p class="product-count">
            Managed by <AtmosphereHandle handle={handle} wraps />
          </p>
        </div>
      </header>
      <p class="list-note">
        People see this name, website and logo when they log in to your app. All
        environments share one login identity.
      </p>

      {/* Something went wrong with the form, so it comes first. */}
      {error && form}
      <section id="login-environments">
        <h2 class="list-title">Login Environments</h2>
        <div class="list">
          {apps.length === 0
            ? (
              <p class="cell acct-empty">
                Nothing here yet. Add one when your app is ready to use the
                login picker.
              </p>
            )
            : apps.map((app) => (
              <EnvironmentRow
                key={app.clientId}
                app={app}
              />
            ))}
        </div>
      </section>
      {!error && form}

      <div class="list acct-apart">
        <a class="cell cell-go" href="/docs/register-app">
          <span class="cell-main">Read the Integration Guide</span>
        </a>
      </div>
    </DeveloperScreen>
  );
}

function AddEnvironmentForm(
  { profile, preferredHosts, values }: Pick<
    DeveloperAppsPageProps,
    "profile" | "preferredHosts" | "values"
  >,
) {
  return (
    <form method="post" data-submit-once="true">
      <input type="hidden" name="owner" value={profile.did} />
      <input type="hidden" name="identity_version" value={profile.updatedAt} />
      <h2 class="list-title">Add an Environment</h2>
      <div class="list">
        <div class="cell cell-stack">
          <label for="client-id">Client ID</label>
          <input
            id="client-id"
            type="url"
            name="client_id"
            value={values.clientId}
            placeholder="https://app.test/client.json"
            autocomplete="off"
            spellcheck={false}
            aria-describedby="client-id-hint"
            required
          />
          <small id="client-id-hint" class="cell-note">
            Use HTTPS. Plain HTTP only works for local development, and custom
            app schemes aren’t accepted.
          </small>
        </div>
        <ReturnUrlsField value={values.allowedReturnUris} />
        <PreferredHostField
          hosts={preferredHosts}
          value={values.preferredAccountHost}
        />
      </div>
      <button
        type="submit"
        class="gel gel-block"
        data-pending-label="Adding environment…"
      >
        <span data-submit-once-label>Add Environment</span>
      </button>
    </form>
  );
}

export function ReturnUrlsField({ value }: { value: string }) {
  return (
    <div class="cell cell-stack">
      <label for="return-urls">Exact Return URLs</label>
      <textarea
        id="return-urls"
        name="allowed_return_uris"
        rows={5}
        placeholder="https://app.example.com/login/callback"
        spellcheck={false}
        aria-describedby="return-urls-hint"
        required
      >
        {value}
      </textarea>
      <small id="return-urls-hint" class="cell-note">
        One per line. Scheme, host, port, path and query must match exactly.
      </small>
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
  return (
    <DeveloperScreen
      account={account}
      back="/account"
      backLabel="Manage"
    >
      <header class="screen-hero">
        <EnvironmentMark />
        <h1>These Login Environments Are Unlinked</h1>
        <p>
          We couldn’t confirm who set up these client IDs. Contact support to
          get them back, or delete the ones you don’t use before setting up a
          new identity.
        </p>
      </header>
      {deleted && (
        <p role="status" class="notice notice-good">
          Login environment deleted.
        </p>
      )}
      {orphanApps.length > 0 && (
        <section id="unlinked-login-environments">
          <h2 class="list-title">Unlinked Login Environments</h2>
          <ul class="list">
            {orphanApps.map((app) => (
              <li key={app.clientId} class="cell acct-row">
                <span class="cell-main">
                  {loginEnvironmentLabel(app.clientId)}
                  <small class="acct-code">{app.clientId}</small>
                </span>
                <ConfirmedActionForm
                  action="/account/developer/apps"
                  fields={{
                    action: "delete-orphan",
                    client_id: app.clientId,
                    confirm_client_id: app.clientId,
                  }}
                  label="Delete"
                  ariaLabel={`Delete environment ${
                    loginEnvironmentLabel(app.clientId)
                  }`}
                  confirmation={`Delete ${
                    loginEnvironmentLabel(app.clientId)
                  }? This client ID will stop working with the Login with Atmosphere picker.`}
                  buttonClass="gel gel-red gel-sm"
                />
              </li>
            ))}
          </ul>
          <p class="list-note">
            Once an environment is deleted, nobody can log in through it.
          </p>
        </section>
      )}
      <h2 class="list-title">Managing Account</h2>
      <div class="list">
        <div class="cell">
          <span class="cell-main">Logged In As</span>
          <span class="cell-value">
            <AtmosphereHandle handle={handle} />
          </span>
        </div>
      </div>
      <form method="post" action="/oauth/add-account">
        <input type="hidden" name="next" value="/account/developer/apps" />
        <input type="hidden" name="action" value="developer" />
        <input type="hidden" name="capability" value="identity" />
        <button type="submit" class="gel gel-silver gel-block">
          Use Another Account
        </button>
      </form>
    </DeveloperScreen>
  );
}

export function AppProfileMark(
  { profile, size }: {
    profile: Pick<LoginAppProfile, "name" | "logoUri">;
    size?: string;
  },
) {
  const initial = profile.name.slice(0, 1).toUpperCase();
  return (
    <span
      class="app-icon host-mark"
      style={{ "--s": size }}
      data-initial={initial}
      aria-hidden="true"
    >
      <b>{initial}</b>
      {profile.logoUri && (
        <img
          src={profile.logoUri}
          alt=""
          decoding="async"
          width={83}
          height={83}
        />
      )}
    </span>
  );
}

export function EnvironmentMark({ size }: { size?: string }) {
  return (
    <span
      class="app-icon acct-environment-mark"
      style={{ "--s": size }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m7.5 7-5 5 5 5m9-10 5 5-5 5M13.8 4.8l-3.6 14.4" />
      </svg>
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
    <div class="cell cell-stack">
      <label for="preferred-host">Preferred Account Host</label>
      <select
        id="preferred-host"
        name="preferred_account_host"
        aria-describedby="preferred-host-hint"
      >
        {
          /* The server ignores `value` on a select, so the saved choice is
           * marked on its option. Otherwise saving would quietly clear it. */
        }
        <option value="">No preferred host</option>
        {valueUnavailable && (
          <option value={value} selected>
            {value} (no longer available)
          </option>
        )}
        {hosts.map((host) => (
          <option
            value={host.host}
            key={host.host}
            selected={host.host === value}
          >
            {host.displayName} ({host.host})
          </option>
        ))}
      </select>
      <small id="preferred-host-hint" class="cell-note">
        Optional. Suggest a host you manage to people creating an account. They
        can still pick another.
      </small>
    </div>
  );
}

function EnvironmentRow({ app }: { app: LoginApp }) {
  return (
    <a class="cell cell-go" href={loginAppDetailPath(app.clientId)}>
      <EnvironmentMark size="2.9rem" />
      <span class="cell-main">
        {loginEnvironmentLabel(app.clientId)}
        <small class="acct-code">{app.clientId}</small>
        <EnvironmentStatus status={app.status} />
        {app.reviewStatus === "requested" && (
          <small>Trusted review requested</small>
        )}
        {app.reviewStatus === "rejected" && (
          <small>Trusted review needs changes</small>
        )}
      </span>
    </a>
  );
}

export function EnvironmentStatus({ status }: { status: LoginApp["status"] }) {
  return (
    <small class="light" data-status={status}>
      {loginEnvironmentStatusLabel(status)}
    </small>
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
  const unavailable = profile && profile.loginAvailability !== "available";
  return (
    <DeveloperScreen
      account={account}
      back={editing ? "/account/developer/apps" : "/account"}
      backLabel={editing ? "Back" : "Manage"}
    >
      <header class="screen-hero">
        {profile && <AppProfileMark profile={profile} />}
        <h1>{editing ? "Edit Login Identity" : "Set Up Login"}</h1>
        <p>
          People see this name, website and logo when they log in to your app.
        </p>
      </header>
      {deleted && (
        <p role="status" class="notice notice-good">
          Login environment deleted.
        </p>
      )}
      {error && <p role="alert" class="notice notice-bad">{error}</p>}
      {unavailable && (
        <p role="status" class="notice">
          This identity can’t be used for login right now. Contact support to
          sort it out.
        </p>
      )}
      <form
        method="post"
        action="/account/developer/apps"
        data-submit-once="true"
      >
        <input type="hidden" name="action" value="identity" />
        <input type="hidden" name="owner" value={account.user?.did} />
        <input
          type="hidden"
          name="identity_version"
          value={fields?.version ?? profile?.updatedAt ?? ""}
        />
        <div class="list">
          <div class="cell">
            <label for="identity-name">App Name</label>
            <input
              id="identity-name"
              name="name"
              value={fields?.name ?? profile?.name ?? ""}
              autocomplete="off"
              required
              maxLength={80}
              disabled={!!unavailable}
            />
          </div>
          <div class="cell cell-drop">
            <label for="identity-homepage">Homepage</label>
            <input
              id="identity-homepage"
              type="url"
              name="homepage"
              value={fields?.homepage ?? profile?.homepage ?? ""}
              placeholder="https://app.example.com"
              autoComplete="url"
              spellcheck={false}
              maxLength={2048}
              aria-describedby="identity-hint"
              disabled={!!unavailable}
            />
          </div>
          <div class="cell cell-drop">
            <label for="identity-logo">Logo URL</label>
            <input
              id="identity-logo"
              type="url"
              name="logo"
              value={fields?.logo ?? profile?.logoUri ?? ""}
              placeholder="https://app.test/icon.png"
              spellcheck={false}
              autocomplete="off"
              maxLength={2048}
              aria-describedby="identity-hint"
              disabled={!!unavailable}
            />
          </div>
        </div>
        <p id="identity-hint" class="list-note">
          The homepage and logo are optional, but a trust review needs both, on
          HTTPS. {editing &&
            "Changing anything here resets trust review for every environment."}
        </p>
        {!unavailable && (
          <button
            class="gel gel-block"
            type="submit"
            data-pending-label="Saving…"
          >
            {editing ? "Save Identity" : "Continue to Client Setup"}
          </button>
        )}
      </form>
      <h2 class="list-title">Managing Account</h2>
      <div class="list">
        <a
          class="cell cell-go"
          href="/oauth/add-account?next=%2Faccount%2Fdeveloper%2Fapps&action=developer&capability=identity"
        >
          <span class="cell-main">
            Logged In As
            <small>Use Another Account</small>
          </span>
          <span class="cell-value">
            <AtmosphereHandle handle={handle} />
          </span>
        </a>
        <a class="cell cell-go" href="/docs/register-app">
          <span class="cell-main">Read the Integration Guide</span>
        </a>
      </div>
      <p class="list-note">
        {editing
          ? "This account manages the identity for all its environments."
          : "Next, you’ll add a client ID and the URLs people return to. Your app doesn’t need a public listing."}
      </p>
    </DeveloperScreen>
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
