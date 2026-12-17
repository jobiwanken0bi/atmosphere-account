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
      class="gel gel-slate gel-sm"
      onClick={onClick}
      aria-live="polite"
    >
      {toast.value ?? label}
    </button>
  );
}
