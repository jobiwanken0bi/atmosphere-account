interface Props {
  action: string;
  fields: Record<string, string>;
  label: string;
  confirmation: string;
  formClass?: string;
  buttonClass?: string;
  ariaLabel?: string;
  pendingLabel?: string;
}

/** A progressively enhanced real POST form for destructive account actions. */
export default function ConfirmedActionForm(
  {
    action,
    fields,
    label,
    confirmation,
    formClass,
    buttonClass = "gel gel-silver gel-sm acct-remove",
    ariaLabel,
    pendingLabel,
  }: Props,
) {
  return (
    <form
      method="post"
      action={action}
      class={formClass}
      data-submit-once="true"
      onSubmit={(event) => {
        if (!globalThis.confirm(confirmation)) event.preventDefault();
      }}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        class={buttonClass}
        aria-label={ariaLabel}
        data-pending-label={pendingLabel ??
          (label.startsWith("Delete") ? "Deleting…" : "Removing…")}
      >
        <span data-submit-once-label>{label}</span>
      </button>
    </form>
  );
}
