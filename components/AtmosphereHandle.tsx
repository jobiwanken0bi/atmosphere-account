import { breakAtDots } from "./break-at-dots.tsx";

interface AtmosphereHandleProps {
  handle: string | null | undefined;
  /** Where a long one may take a second line. */
  wraps?: boolean;
  class?: string;
}

export default function AtmosphereHandle(
  { handle, wraps = false, class: className = "" }: AtmosphereHandleProps,
) {
  const normalized = (handle ?? "").trim().replace(/^@+/, "");
  if (!normalized) return null;
  return (
    <span
      class={`atmosphere-handle${className ? ` ${className}` : ""}`}
      aria-label={`@${normalized}`}
    >
      <span class="atmosphere-handle-icon" aria-hidden="true" />
      <span class="atmosphere-handle-text">
        {wraps ? breakAtDots(normalized) : normalized}
      </span>
    </span>
  );
}
