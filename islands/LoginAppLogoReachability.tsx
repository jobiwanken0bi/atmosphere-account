import { useEffect } from "preact/hooks";
import { useSignal } from "@preact/signals";

type Status = "checking" | "pass" | "fail" | "missing";

export default function LoginAppLogoReachability(
  { url }: { url: string | null },
) {
  const status = useSignal<Status>(url ? "checking" : "missing");

  useEffect(() => {
    if (!url) {
      status.value = "missing";
      return;
    }
    status.value = "checking";
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      status.value = "pass";
    };
    img.onerror = () => {
      status.value = "fail";
    };
    img.src = url;
  }, [url]);

  const copy = copyFor(status.value);
  return (
    <div class="cell acct-check" data-status={copy.tone}>
      <span class="cell-main">
        <span class="sr-only">{`${copy.badge}: `}</span>
        Logo Loads
        <small>{copy.body}</small>
      </span>
    </div>
  );
}

function copyFor(status: Status): {
  tone: "pass" | "warn" | "fail";
  badge: string;
  body: string;
} {
  if (status === "pass") {
    return {
      tone: "pass",
      badge: "Passed",
      body: "The logo loaded in this browser.",
    };
  }
  if (status === "fail") {
    return {
      tone: "fail",
      badge: "Needs fixing",
      body: "This browser couldn’t load the logo URL.",
    };
  }
  if (status === "missing") {
    return {
      tone: "warn",
      badge: "Worth a look",
      body: "Add a logo URL so people can recognize the app in the picker.",
    };
  }
  return {
    tone: "warn",
    badge: "Worth a look",
    body: "Checking whether the logo loads…",
  };
}
