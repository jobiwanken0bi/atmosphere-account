import { useSignal } from "@preact/signals";

interface Props {
  did: string;
  handle: string;
  name: string;
  /** Contact email captured at request time (always present for `requested` rows). */
  email: string;
  /** ms epoch — when the row entered the `requested` state. */
  requestedAt: number;
  copy: {
    grant: string;
    deny: string;
    denyPrompt: string;
    grantedLabel: string;
    deniedLabel: string;
    requestedAtLabel: string;
    emailLabel: string;
    viewProfile: string;
    error: string;
  };
}

type Status =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "granted" }
  | { kind: "denied" }
  | { kind: "error"; text: string };

/**
 * Per-row Grant / Deny widget on /admin/icon-access. Mirrors the
 * structure of AdminReportRow — the grid layout is server-rendered
 * around it, this island only owns the buttons and the optimistic
 * "Granted / Denied" state pill.
 */
export default function AdminIconAccessRow(p: Props) {
  const status = useSignal<Status>({ kind: "idle" });

  const grant = async () => {
    status.value = { kind: "submitting" };
    try {
      const r = await fetch(
        `/api/admin/icon-access/${encodeURIComponent(p.did)}/grant`,
        { method: "POST" },
      );
      if (!r.ok) throw new Error(await r.text());
      status.value = { kind: "granted" };
    } catch (err) {
      status.value = {
        kind: "error",
        text: err instanceof Error ? err.message : String(err),
      };
    }
  };

  const deny = async () => {
    const reason = globalThis.prompt(p.copy.denyPrompt, "");
    // An empty / cancelled prompt means abort — but a valid empty
    // string from the user is allowed; deny without a reason is fine
    // (admin may not want to share their rationale).
    if (reason === null) return;
    status.value = { kind: "submitting" };
    try {
      const r = await fetch(
        `/api/admin/icon-access/${encodeURIComponent(p.did)}/deny`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reason: reason.trim() || undefined }),
        },
      );
      if (!r.ok) throw new Error(await r.text());
      status.value = { kind: "denied" };
    } catch (err) {
      status.value = {
        kind: "error",
        text: err instanceof Error ? err.message : String(err),
      };
    }
  };

  if (status.value.kind === "granted") {
    return (
      <div class="cell">
        <span class="cell-main">{p.name}</span>
        <span class="cell-value" role="status">{p.copy.grantedLabel}</span>
      </div>
    );
  }
  if (status.value.kind === "denied") {
    return (
      <div class="cell">
        <span class="cell-main">{p.name}</span>
        <span class="cell-value" role="status">{p.copy.deniedLabel}</span>
      </div>
    );
  }

  const requested = new Date(p.requestedAt).toISOString().slice(0, 10);
  const submitting = status.value.kind === "submitting";

  return (
    <div class="cell acct-desk-row">
      <span class="cell-main">
        {p.name}
        <small>@{p.handle}</small>
        <small class="acct-code">{p.did}</small>
        <small>
          {p.copy.emailLabel}: <a href={`mailto:${p.email}`}>{p.email}</a>
        </small>
        <small>{p.copy.requestedAtLabel} {requested}</small>
      </span>
      <button
        type="button"
        class="gel gel-sm"
        onClick={grant}
        disabled={submitting}
      >
        {submitting ? "…" : p.copy.grant}
      </button>
      <button
        type="button"
        class="gel gel-silver gel-sm acct-remove"
        onClick={deny}
        disabled={submitting}
      >
        {p.copy.deny}
      </button>
      {status.value.kind === "error" && (
        <p class="cell-error" role="alert">
          {p.copy.error}: {status.value.text}
        </p>
      )}
    </div>
  );
}
