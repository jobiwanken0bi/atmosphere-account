import { useSignal } from "@preact/signals";

interface Props {
  did: string;
  handle: string;
  name: string;
  reason: string;
  by: string;
  at: number;
  copy: {
    reasonLabel: string;
    byLabel: string;
    atLabel: string;
    restore: string;
    confirmRestore: string;
    restored: string;
    error: string;
  };
}

/**
 * Single row in /admin/takedowns. Shows the taken-down profile's
 * metadata + a Restore button that POSTs to
 * /api/admin/profiles/:did/restore. On success the row collapses to a
 * lightweight "restored" confirmation so the page doesn't need a full
 * reload to feel responsive.
 */
export default function AdminTakedownRow(p: Props) {
  const status = useSignal<
    | { kind: "idle" }
    | { kind: "submitting" }
    | { kind: "done" }
    | { kind: "error"; text: string }
  >({ kind: "idle" });

  const restore = async () => {
    if (!confirm(p.copy.confirmRestore)) return;
    status.value = { kind: "submitting" };
    try {
      const r = await fetch(
        `/api/admin/profiles/${encodeURIComponent(p.did)}/restore`,
        { method: "POST" },
      );
      if (!r.ok) throw new Error(await r.text());
      status.value = { kind: "done" };
    } catch (err) {
      status.value = {
        kind: "error",
        text: err instanceof Error ? err.message : String(err),
      };
    }
  };

  if (status.value.kind === "done") {
    return (
      <div class="cell">
        <span class="cell-main">@{p.handle}</span>
        <span class="cell-value" role="status">{p.copy.restored}</span>
      </div>
    );
  }

  const at = new Date(p.at).toISOString().slice(0, 10);
  return (
    <div class="cell acct-desk-row">
      <span class="cell-main">
        {p.name}
        <small>@{p.handle}</small>
        <small>{p.copy.reasonLabel}: {p.reason}</small>
        <small>{p.copy.atLabel} {at}</small>
        <small>
          {p.copy.byLabel} <span class="acct-code">{p.by}</span>
        </small>
      </span>
      <button
        type="button"
        class="gel gel-silver gel-sm"
        onClick={restore}
        disabled={status.value.kind === "submitting"}
      >
        {p.copy.restore}
      </button>
      {status.value.kind === "error" && (
        <p class="cell-error" role="alert">
          {p.copy.error}: {status.value.text}
        </p>
      )}
    </div>
  );
}
