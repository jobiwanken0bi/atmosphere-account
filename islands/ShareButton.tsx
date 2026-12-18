import { useEffect } from "preact/hooks";
import { useSignal } from "@preact/signals";

export interface ShareButtonCopy {
  /** Default action label (e.g. "Share"). */
  button: string;
  /** Fallback action label when only copy-to-clipboard is available. */
  copyLink: string;
  /** Said on the button after a successful copy. */
  copied: string;
  /** Said on the button when the clipboard is blocked. */
  copyFailed: string;
}

interface Props {
  /**
   * URL to share. Made absolute by the caller — passing the full
   * `https://...` form means the Web Share API and the clipboard
   * fallback both produce the same string.
   */
  url: string;
  /** Card title (used by the native share sheet). */
  title: string;
  /** Card body (used by the native share sheet). */
  text?: string;
  copy: ShareButtonCopy;
}

/**
 * Opens the phone's share sheet where there is one, and copies the link
 * everywhere else. The button itself says what happened.
 */
export default function ShareButton({ url, title, text, copy }: Props) {
  const canShare = useSignal(false);
  const toast = useSignal<string | null>(null);
  const busy = useSignal(false);

  useEffect(() => {
    canShare.value = typeof navigator !== "undefined" &&
      typeof (navigator as Navigator & { share?: unknown }).share ===
        "function";
  }, []);

  useEffect(() => {
    if (!toast.value) return;
    const id = setTimeout(() => {
      toast.value = null;
    }, 2400);
    return () => clearTimeout(id);
  }, [toast.value]);

  const onClick = async () => {
    if (busy.value) return;
    busy.value = true;
    try {
      const nav = navigator as Navigator & {
        share?: (data: ShareData) => Promise<void>;
      };
      if (canShare.value && typeof nav.share === "function") {
        try {
          await nav.share({ title, text, url });
        } catch (_) {
          /** AbortError on dismiss is normal; nothing to do. */
        }
        return;
      }
      try {
        await navigator.clipboard.writeText(url);
        toast.value = copy.copied;
      } catch (_) {
        toast.value = copy.copyFailed;
      }
    } finally {
      busy.value = false;
    }
  };

  const label = canShare.value ? copy.button : copy.copyLink;
  return (
    <button
      type="button"
      class="gel gel-silver gel-sm"
      onClick={onClick}
      aria-live="polite"
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        {canShare.value
          ? (
            <path d="M10 12V1.8m-3.5 3.5L10 1.8l3.5 3.5M6 8H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-2" />
          )
          : (
            <path d="m8 12 4-4M7 8l-3.6 3.6a3.54 3.54 0 0 0 5 5L12 13M8 7l3.6-3.6a3.54 3.54 0 0 1 5 5L13 12" />
          )}
      </svg>
      {toast.value ?? label}
    </button>
  );
}
