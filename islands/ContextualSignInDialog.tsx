import { createPortal } from "preact/compat";
import { useEffect, useId } from "preact/hooks";
import { WindowBar } from "../components/SkyFrame.tsx";
import type { OAuthAction } from "../lib/oauth-action.ts";
import type { OAuthCapability } from "../lib/oauth-scopes.ts";
import {
  authActionCopy,
  oauthActionAllowsAccountCreation,
} from "../lib/oauth-action-copy.ts";
import { ensureSigninFormRuntime } from "../lib/signin-form-runtime.ts";
import { useDialog } from "../lib/use-dialog.ts";
import SignInForm from "./SignInForm.tsx";

interface Props {
  fallbackHref: string;
  returnTo: string;
  action: OAuthAction;
  capabilities: readonly OAuthCapability[];
  targetName: string;
  onClose: () => void;
  closeLabel?: string;
  intent?: "user" | "project";
  rememberedAccounts?: Array<{ did: string; handle: string }>;
  initialHandle?: string;
  initialDid?: string;
  onAuthorizationStart?: () => void;
  allowAccountCreation?: boolean;
  forceReauthorization?: boolean;
  restrictToInitialHandle?: boolean;
  /** Optional task-specific explanation. The dialog title and actions remain
   * shared so contextual entry points cannot drift from the login UX. */
  bodyOverride?: string;
}

/**
 * Shared first-party account chooser for action CTAs. The trigger keeps a
 * contextual `/signin` href for no-JS and modified-click fallbacks; this
 * dialog is the progressively enhanced in-page experience.
 */
export default function ContextualSignInDialog(
  props: Props,
) {
  return createPortal(
    <div
      class="modal-backdrop contextual-signin-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
    >
      <ContextualSignInDialogCard {...props} />
    </div>,
    document.body,
  );
}

/** Portal-free dialog body so the complete account chooser can be covered by
 * focused server-rendering tests as well as the live island flow. */
export function ContextualSignInDialogCard(
  {
    returnTo,
    action,
    capabilities,
    targetName,
    onClose,
    intent,
    rememberedAccounts = [],
    initialHandle,
    initialDid,
    onAuthorizationStart,
    allowAccountCreation: allowAccountCreationOverride,
    forceReauthorization = false,
    restrictToInitialHandle = false,
    bodyOverride,
  }: Props,
) {
  const copy = authActionCopy(action, targetName);
  const dialogTitle = contextualDialogTitle(forceReauthorization);
  const restrictAccount = restrictToInitialHandle && !!initialHandle &&
    !!initialDid;
  const allowAccountCreation = !restrictAccount &&
    (allowAccountCreationOverride ?? oauthActionAllowsAccountCreation(action));
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const titleId = `contextual-signin-title-${id}`;
  const bodyId = `contextual-signin-body-${id}`;
  const dialogRef = useDialog<HTMLDivElement>(true, onClose);
  const body = bodyOverride ??
    ((restrictAccount || forceReauthorization) && initialHandle
      ? copy.upgradeBody(initialHandle)
      : copy.signInBody);

  useEffect(() => {
    // These form-only modules are deferred until an action actually opens the
    // chooser. The form remains a complete server fallback while they load.
    ensureSigninFormRuntime();
  }, []);

  return (
    <div
      class="screen signin-modal-card"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={body ? bodyId : undefined}
      tabIndex={-1}
    >
      <WindowBar
        navigation={
          <button
            type="button"
            class="gel gel-red gel-sm auth-dialog-close"
            aria-label={forceReauthorization
              ? "Close permission request"
              : "Close login"}
            onClick={onClose}
          >
            <svg aria-hidden="true" width="11" height="11" viewBox="0 0 12 12">
              <path
                d="M2 2l8 8m0-8-8 8"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
            Close
          </button>
        }
      />
      <div class="screen-body">
        <h2 id={titleId} class="auth-brand-title">{dialogTitle}</h2>
        {body && <p id={bodyId} class="signin-modal-body">{body}</p>}
        <SignInForm
          returnTo={returnTo}
          intent={intent}
          capabilities={capabilities}
          action={action}
          targetName={targetName}
          rememberedAccounts={restrictAccount
            ? rememberedAccounts.filter(({ did }) => did === initialDid)
            : rememberedAccounts}
          initialHandle={initialHandle}
          initialDid={restrictAccount ? initialDid : undefined}
          allowAccountCreation={allowAccountCreation}
          submitLabel="Continue"
          forceReauthorization={forceReauthorization}
          lockInitialHandle={restrictAccount}
          onAuthorizationStart={onAuthorizationStart}
        />
      </div>
    </div>
  );
}

export function contextualDialogTitle(forceReauthorization: boolean): string {
  return forceReauthorization ? "Additional Permission Required" : "Login";
}
