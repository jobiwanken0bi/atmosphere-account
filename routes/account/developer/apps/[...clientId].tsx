import CopyTextButton from "../../../../islands/CopyTextButton.tsx";
import DeveloperAppTestConsole from "../../../../islands/DeveloperAppTestConsole.tsx";
import LoginAppLogoReachability from "../../../../islands/LoginAppLogoReachability.tsx";
import ConfirmedActionForm from "../../../../islands/ConfirmedActionForm.tsx";
import { define } from "../../../../utils.ts";
import { proxyAppviewPageResponse } from "../../../../lib/appview-client.ts";
import { loginPickerOriginForRequest } from "../../../../lib/atmosphere-origins.ts";
import { buildAccountMenuProps } from "../../../../lib/account-menu-props.ts";
import {
  buildLoginAppProductionChecks,
  buildLoginAppReadiness,
  deleteLoginAppForOwner,
  getLoginAppForOwner,
  getLoginAppProfileForOwner,
  listLoginPreferredHostChoicesForApp,
  type LoginApp,
  loginAppDetailPath,
  type LoginAppIdentityCheck,
  type LoginAppReadiness,
  loginAppStatusLabel,
  LoginRequestError,
  registerLoginAppForOwner,
  requestLoginAppTrustReview,
  splitAllowedReturnUris,
} from "../../../../lib/atmosphere-login.ts";
import {
  readFormDataRequestWithLimit,
  rejectLargeRequest,
  RequestBodyTooLargeError,
} from "../../../../lib/security.ts";
import { enforceDurableRateLimit } from "../../../../lib/rate-limit.ts";
import { type AccountHost } from "../../../../lib/account-hosts.ts";
import { developerAuthorizationHref } from "../../../../lib/oauth-entry-context.ts";
import { loginEnvironmentLabel } from "../../../../lib/login-environment-display.ts";
import {
  AppProfileMark,
  DeveloperScreen,
  EnvironmentMark,
  EnvironmentStatus,
  limitDeveloperPages,
  PreferredHostField,
  ReturnUrlsField,
} from "../apps.tsx";

type LoginAppProfile = NonNullable<
  Awaited<ReturnType<typeof getLoginAppProfileForOwner>>
>;

interface DeveloperAppFormValues {
  allowedReturnUris: string;
  preferredAccountHost: string;
}

interface DeveloperAppDetailProps {
  account: ReturnType<typeof buildAccountMenuProps>;
  profile: LoginAppProfile;
  app: LoginApp | null;
  checks: LoginAppIdentityCheck[];
  readiness: LoginAppReadiness | null;
  defaultOrigin: string;
  values: DeveloperAppFormValues;
  claimedHosts: AccountHost[];
  reviewNotes: string;
  error: string | null;
  message: string | null;
  status: number;
}

const MAX_DEVELOPER_APP_DETAIL_FORM_BYTES = 32_768;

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
    } catch {
      return appviewUnavailable();
    }
    if (!profile) return redirectTo("/account/developer/apps");

    let app: LoginApp | null;
    try {
      app = await getLoginAppForOwner(
        user.did,
        clientIdFromParams(ctx.params.clientId),
      );
    } catch {
      return appviewUnavailable();
    }
    let claimedHosts: AccountHost[];
    try {
      claimedHosts = await loadPreferredHostChoices(user.did, profile);
    } catch {
      return appviewUnavailable();
    }
    if (!app) {
      return ctx.render(
        <DeveloperAppDetailPage
          account={buildAccountMenuProps(ctx.state)}
          profile={profile}
          app={null}
          checks={[]}
          readiness={null}
          defaultOrigin={loginPickerOriginForRequest(ctx.url, ctx.req.headers)}
          values={emptyValues()}
          claimedHosts={claimedHosts}
          reviewNotes=""
          error="Login environment not found."
          message={null}
          status={404}
        />,
        { status: 404 },
      );
    }

    const checks = await buildLoginAppProductionChecks(app);
    const readiness = buildLoginAppReadiness(app, checks);
    return ctx.render(
      <DeveloperAppDetailPage
        account={buildAccountMenuProps(ctx.state)}
        profile={profile}
        app={app}
        checks={checks}
        readiness={readiness}
        defaultOrigin={loginPickerOriginForRequest(ctx.url, ctx.req.headers)}
        values={valuesFromApp(app)}
        claimedHosts={claimedHosts}
        reviewNotes={app.reviewNotes ?? ""}
        error={null}
        message={messageFor(ctx.url.searchParams.get("saved"))}
        status={200}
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

    let profile: LoginAppProfile | null;
    try {
      profile = await getLoginAppProfileForOwner(user.did);
    } catch {
      return appviewUnavailable();
    }
    if (!profile) return redirectTo("/account/developer/apps");

    const limited = await enforceDurableRateLimit(ctx.req, {
      scope: "developer-app-update",
      account: user.did,
      capacity: 20,
      refillMs: 60_000,
    });
    if (limited) return limited;

    const large = rejectLargeRequest(
      ctx.req,
      MAX_DEVELOPER_APP_DETAIL_FORM_BYTES,
    );
    if (large) return large;

    const clientId = clientIdFromParams(ctx.params.clientId);
    let claimedHosts: AccountHost[];
    try {
      claimedHosts = await loadPreferredHostChoices(user.did);
    } catch {
      return appviewUnavailable();
    }
    let app: LoginApp | null;
    try {
      app = await getLoginAppForOwner(user.did, clientId);
    } catch {
      return appviewUnavailable();
    }
    if (!app) {
      return ctx.render(
        <DeveloperAppDetailPage
          account={buildAccountMenuProps(ctx.state)}
          profile={profile}
          app={null}
          checks={[]}
          readiness={null}
          defaultOrigin={loginPickerOriginForRequest(ctx.url, ctx.req.headers)}
          values={emptyValues()}
          claimedHosts={claimedHosts}
          reviewNotes=""
          error="Login environment not found."
          message={null}
          status={404}
        />,
        { status: 404 },
      );
    }

    let form: FormData | null;
    try {
      form = await readFormDataRequestWithLimit(
        ctx.req,
        MAX_DEVELOPER_APP_DETAIL_FORM_BYTES,
      );
    } catch (error) {
      return new Response(
        error instanceof RequestBodyTooLargeError
          ? "request body too large"
          : "invalid login environment form",
        { status: error instanceof RequestBodyTooLargeError ? 413 : 400 },
      );
    }
    const action = formText(form, "action");
    const values = valuesFromForm(form, app);
    const reviewNotes = formText(form, "review_notes");
    try {
      if (action === "delete") {
        return await deleteLoginEnvironmentAction(
          user.did,
          clientId,
          formText(form, "confirm_client_id"),
        );
      }
      if (action === "request-review") {
        await requestLoginAppTrustReview(user.did, clientId, reviewNotes);
        return redirectTo(`${loginAppDetailPath(clientId)}?saved=review`);
      }
      if (action !== "save") {
        throw new LoginRequestError("Unknown login environment action");
      }
      await registerLoginAppForOwner(user.did, {
        clientId,
        allowedReturnUris: splitAllowedReturnUris(values.allowedReturnUris),
        preferredAccountHost: values.preferredAccountHost,
        expectedEnvironmentRevision: formText(
          form,
          "expected_environment_revision",
        ),
      });
      return redirectTo(`${loginAppDetailPath(clientId)}?saved=environment`);
    } catch (err) {
      const current = await getLoginAppForOwner(user.did, clientId).catch(() =>
        app
      );
      const checks = current
        ? await buildLoginAppProductionChecks(current)
        : [];
      const readiness = current
        ? buildLoginAppReadiness(current, checks)
        : null;
      const status = err instanceof LoginRequestError ? err.status : 400;
      return ctx.render(
        <DeveloperAppDetailPage
          account={buildAccountMenuProps(ctx.state)}
          profile={profile}
          app={current}
          checks={checks}
          readiness={readiness}
          defaultOrigin={loginPickerOriginForRequest(ctx.url, ctx.req.headers)}
          values={status === 409 && current ? valuesFromApp(current) : values}
          claimedHosts={claimedHosts}
          reviewNotes={reviewNotes}
          error={err instanceof LoginRequestError
            ? err.message
            : "The login environment could not be saved. Please try again."}
          message={null}
          status={status}
        />,
        { status },
      );
    }
  },
});

function appviewUnavailable(): Response {
  console.error("[appview] developer environment unavailable");
  return new Response(
    "Developer settings are temporarily unavailable.",
    {
      status: 503,
      headers: {
        "cache-control": "no-store",
        "content-type": "text/plain; charset=utf-8",
      },
    },
  );
}

export function DeveloperAppDetailPage(
  {
    account,
    profile,
    app,
    checks,
    readiness,
    defaultOrigin,
    values,
    claimedHosts,
    reviewNotes,
    error,
    message,
  }: DeveloperAppDetailProps,
) {
  const label = app ? loginEnvironmentLabel(app.clientId) : "Environment";
  return (
    <DeveloperScreen
      account={account}
      back="/account/developer/apps#login-environments"
      backLabel="Back"
    >
      {!app
        ? (
          <header class="screen-hero">
            <EnvironmentMark />
            <h1>Login Environment Not Found</h1>
            <p>It may have been deleted, or it belongs to another account.</p>
          </header>
        )
        : (
          <>
            {message && (
              <p role="status" class="notice notice-good">{message}</p>
            )}
            {error && <p role="alert" class="notice notice-bad">{error}</p>}
            <header class="product">
              <EnvironmentMark size="5.2rem" />
              <div>
                <h1>
                  {label.split(/(?<=\.)/).map((part, index) => (
                    <span key={index}>
                      {part}
                      <wbr />
                    </span>
                  ))}
                </h1>
                <p class="product-domain">For {profile.name}</p>
                <EnvironmentStatus status={app.status} />
              </div>
            </header>

            <h2 class="list-title">Addresses</h2>
            <ul class="list">
              <AddressRow label="Client ID" value={app.clientId} />
              {app.allowedReturnUris.map((uri) => (
                <AddressRow key={uri} label="Return URL" value={uri} />
              ))}
            </ul>

            <form method="post" data-submit-once="true">
              <input type="hidden" name="action" value="save" />
              <input
                type="hidden"
                name="expected_environment_revision"
                value={app.environmentRevision ?? ""}
              />
              <h2 class="list-title">
                Edit Login Environment
              </h2>
              <div class="list">
                <ReturnUrlsField value={values.allowedReturnUris} />
                <PreferredHostField
                  hosts={claimedHosts}
                  value={values.preferredAccountHost}
                />
              </div>
              <p class="list-note">
                Changing the URLs of a trusted environment sends it back to
                review. For a different client ID, add another environment.
              </p>
              <button
                type="submit"
                class="gel gel-block"
                data-pending-label="Saving changes…"
              >
                <span data-submit-once-label>Save Changes</span>
              </button>
            </form>

            <WhatPeopleSee app={app} />

            {readiness && (
              <ProductionChecks
                app={app}
                checks={checks}
                readiness={readiness}
              />
            )}

            <TrustReview
              app={app}
              ready={readiness?.state === "ready"}
              reviewNotes={reviewNotes}
            />

            <DeveloperAppTestConsole
              app={{
                clientId: app.clientId,
                appName: app.appName,
                appUri: app.appUri,
                logoUri: app.logoUri,
                allowedReturnUris: app.allowedReturnUris,
                status: app.status,
              }}
              defaultOrigin={defaultOrigin}
            />

            <section class="acct-apart">
              <ConfirmedActionForm
                action={loginAppDetailPath(app.clientId)}
                fields={{
                  action: "delete",
                  confirm_client_id: app.clientId,
                }}
                label="Delete Environment"
                confirmation={`Delete ${
                  loginEnvironmentLabel(app.clientId)
                }? Apps using this client ID will stop working with the Login with Atmosphere picker.`}
                buttonClass="gel gel-red gel-block"
              />
              <p class="list-note">
                Removes this client ID and its return URLs. Apps using it won’t
                be able to start Login with Atmosphere.
              </p>
            </section>
          </>
        )}
    </DeveloperScreen>
  );
}

function AddressRow({ label, value }: { label: string; value: string }) {
  return (
    <li class="cell">
      <span class="cell-main">
        {label}
        <small class="acct-code">{value}</small>
      </span>
      <CopyTextButton text={value} ariaLabel={`Copy ${label} ${value}`} />
    </li>
  );
}

function WhatPeopleSee({ app }: { app: LoginApp }) {
  return (
    <section>
      <h2 class="list-title">What People See</h2>
      <div class="list">
        <div class="cell">
          <AppProfileMark
            profile={{ name: app.appName, logoUri: app.logoUri }}
            size="2.9rem"
          />
          <span class="cell-main">
            {app.appName}
            <small>{displayUrl(app.appUri)}</small>
          </span>
          <span class="cell-value">{loginAppStatusLabel(app.status)}</span>
        </div>
        <a class="cell cell-go" href="/account/developer/apps?identity=edit">
          <span class="cell-main">Edit Login Identity</span>
        </a>
      </div>
      <p class="list-note">
        The name, homepage and logo come from {app.appName}’s login identity.
      </p>
    </section>
  );
}

function TrustReview(
  { app, ready, reviewNotes }: {
    app: LoginApp;
    ready: boolean;
    reviewNotes: string;
  },
) {
  const state = (
    <>
      <p class="cell acct-empty">{reviewCopy(app)}</p>
      {app.reviewDecisionReason && (
        <div class="cell">
          <span class="cell-main">
            Note from the Reviewer
            <small>{app.reviewDecisionReason}</small>
          </span>
        </div>
      )}
    </>
  );
  return (
    <section>
      <h2 class="list-title">{reviewHeading(app)}</h2>
      {app.status === "trusted" || app.status === "blocked"
        ? <div class="list">{state}</div>
        : (
          <form method="post" data-submit-once="true">
            <input type="hidden" name="action" value="request-review" />
            <div class="list">
              {state}
              <div class="cell cell-stack">
                <label for="review-notes">Notes for the Reviewer</label>
                <textarea
                  id="review-notes"
                  name="review_notes"
                  rows={4}
                  placeholder="What the app does, who looks after it and which domains should be trusted."
                  required
                >
                  {reviewNotes}
                </textarea>
              </div>
            </div>
            <button
              type="submit"
              disabled={!ready}
              class="gel gel-silver gel-block"
              data-pending-label="Requesting review…"
              aria-describedby={ready ? undefined : "review-wait"}
            >
              <span data-submit-once-label>
                {app.reviewStatus === "requested"
                  ? "Update Review Request"
                  : "Request Trusted Review"}
              </span>
            </button>
            {!ready && (
              <p id="review-wait" class="list-note">
                You can ask for a review once the checks above are ready.
              </p>
            )}
          </form>
        )}
    </section>
  );
}

/** What needs doing shows first. What already passes folds away. */
function ProductionChecks(
  { app, checks, readiness }: {
    app: LoginApp;
    checks: LoginAppIdentityCheck[];
    readiness: LoginAppReadiness;
  },
) {
  const passed = checks.filter((check) => check.status === "pass");
  const open = checks.filter((check) => check.status !== "pass");
  const tone = readiness.tone === "pass"
    ? "notice notice-good"
    : readiness.tone === "fail"
    ? "notice notice-bad"
    : "notice";
  return (
    <section>
      <h2 id="production-checks" class="list-title">Production Checks</h2>
      <p class={`${tone} acct-readiness`}>
        <span>
          <strong>{readiness.label}.</strong> {readiness.body}
        </span>
      </p>
      <div class="list">
        {open.map((check) => <CheckRow key={check.key} check={check} />)}
        <LoginAppLogoReachability url={app.logoUri} />
        {passed.length > 0 && (
          <details class="more acct-choice">
            <summary class="cell">
              <span class="cell-main">
                {passed.length === 1
                  ? "1 Check Passed"
                  : `${passed.length} Checks Passed`}
              </span>
            </summary>
            {passed.map((check) => <CheckRow key={check.key} check={check} />)}
          </details>
        )}
      </div>
      <a
        class="gel gel-silver gel-block acct-again"
        href={loginAppDetailPath(app.clientId)}
      >
        Run Checks Again
      </a>
    </section>
  );
}

function CheckRow({ check }: { check: LoginAppIdentityCheck }) {
  return (
    <div class="cell acct-check" data-status={check.status}>
      <span class="cell-main">
        <span class="sr-only">
          {check.status === "pass"
            ? "Passed: "
            : check.status === "warn"
            ? "Worth a look: "
            : "Needs fixing: "}
        </span>
        {check.label}
        <small>{check.body}</small>
        {check.href && (
          <a href={check.href} target="_blank" rel="noopener noreferrer">
            {check.hrefLabel ?? "Open"}
            <span class="sr-only">(opens in a new tab)</span>
          </a>
        )}
      </span>
    </div>
  );
}

function clientIdFromParams(value: string | undefined): string {
  try {
    return decodeURIComponent(value ?? "");
  } catch {
    return "";
  }
}

function redirectToSignin(url: URL): Response {
  return redirectTo(developerAuthorizationHref(url));
}

function redirectTo(location: string): Response {
  return new Response(null, { status: 303, headers: { location } });
}

export async function deleteLoginEnvironmentAction(
  ownerDid: string,
  clientId: string,
  confirmedClientId: string,
  remove: (
    ownerDid: string,
    clientId: string,
  ) => Promise<boolean> = deleteLoginAppForOwner,
): Promise<Response> {
  if (confirmedClientId !== clientId) {
    throw new LoginRequestError(
      "Reload this login environment before deleting it.",
      409,
    );
  }
  if (!await remove(ownerDid, clientId)) {
    throw new LoginRequestError("Login environment not found", 404);
  }
  return redirectTo(
    "/account/developer/apps?deleted=1#login-environments",
  );
}

function emptyValues(): DeveloperAppFormValues {
  return {
    allowedReturnUris: "",
    preferredAccountHost: "",
  };
}

function valuesFromApp(app: LoginApp): DeveloperAppFormValues {
  return {
    allowedReturnUris: app.allowedReturnUris.join("\n"),
    preferredAccountHost: app.preferredAccountHost ?? "",
  };
}

function valuesFromForm(
  form: FormData | null,
  fallback: LoginApp,
): DeveloperAppFormValues {
  return {
    allowedReturnUris: formText(form, "allowed_return_uris") ||
      fallback.allowedReturnUris.join("\n"),
    preferredAccountHost: form?.has("preferred_account_host")
      ? formText(form, "preferred_account_host")
      : fallback.preferredAccountHost ?? "",
  };
}

async function loadPreferredHostChoices(
  did: string,
  profile?: LoginAppProfile,
): Promise<AccountHost[]> {
  return await listLoginPreferredHostChoicesForApp(did, profile);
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

function messageFor(value: string | null): string | null {
  if (value === "environment") return "Login environment updated.";
  if (value === "review") return "Trusted review requested.";
  return null;
}

function reviewHeading(app: LoginApp): string {
  if (app.status === "trusted") return "Trusted";
  if (app.status === "blocked") return "Blocked";
  if (app.reviewStatus === "requested") return "Review Requested";
  if (app.reviewStatus === "rejected") return "Review Needed";
  return "Trusted Review";
}

function reviewCopy(app: LoginApp): string {
  if (app.status === "trusted") {
    return "This environment is shown as trusted for the app in the picker.";
  }
  if (app.status === "blocked") {
    return "This environment cannot use Login with Atmosphere.";
  }
  if (app.reviewStatus === "requested") {
    return "This environment is in the trust review queue.";
  }
  if (app.reviewStatus === "rejected") {
    return "The last trusted review request was not approved. Update details and request review again.";
  }
  return "Request review when the login identity and exact return URLs are ready.";
}
