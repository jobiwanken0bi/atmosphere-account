import {
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import {
  contextualDialogTitle,
  ContextualSignInDialogCard,
} from "./ContextualSignInDialog.tsx";

Deno.test("contextual account dialogs distinguish sign-in from scope upgrades", () => {
  assertEquals(contextualDialogTitle(false), "Login");
  assertEquals(contextualDialogTitle(true), "Additional Permission Required");
});

Deno.test("review and report dialogs share one branded account-creation path", () => {
  for (
    const authorization of [
      { action: "review" as const, capabilities: ["review"] as const },
      {
        action: "report_review" as const,
        capabilities: ["identity"] as const,
      },
    ]
  ) {
    const html = renderToString(h(ContextualSignInDialogCard, {
      fallbackHref: "/signin",
      returnTo: "/apps/tangled?review=compose",
      targetName: "Tangled",
      onClose: () => {},
      ...authorization,
    }));

    assertStringIncludes(
      html,
      'class="screen signin-modal-card"',
    );
    assertStringIncludes(html, '<div class="window-bar"><button');
    assertStringIncludes(html, "auth-dialog-close");
    assertStringIncludes(html, '<div class="screen-body"><h2');
    assertStringIncludes(html, 'class="auth-brand-title"');
    assertStringIncludes(html, 'src="/union.svg');
    assertStringIncludes(html, 'aria-label="Close login"');
    assertEquals(
      html.split("Create an Atmosphere Account").length - 1,
      1,
    );
    assertEquals(html.includes("Need an account?"), false);
    assertEquals(html.includes("signin-modal-account-link"), false);
    assertStringIncludes(
      html,
      '<button type="submit" class="signin-form-submit">Continue</button>',
    );
  }
});

Deno.test("contextual dialog preserves task-specific permission copy", () => {
  const html = renderToString(h(ContextualSignInDialogCard, {
    fallbackHref: "/signin",
    returnTo: "/apps/tangled?favorite=save",
    targetName: "Tangled",
    action: "favorite",
    capabilities: ["favorite"],
    bodyOverride:
      "Choose the account that will save this app. We’ll only request favorite access.",
    onClose: () => {},
  }));

  assertStringIncludes(
    html,
    "Choose the account that will save this app. We’ll only request favorite access.",
  );
  assertStringIncludes(
    html,
    '<button type="submit" class="signin-form-submit">Continue</button>',
  );
});

Deno.test("review login explains the action while keeping the shared product heading", () => {
  const html = renderToString(h(ContextualSignInDialogCard, {
    fallbackHref: "/signin",
    returnTo: "/apps/tangled?review=compose",
    targetName: "Tangled",
    action: "review",
    capabilities: ["review"],
    onClose: () => {},
  }));

  assertStringIncludes(html, "Login with Atmosphere");
  assertStringIncludes(
    html,
    "Login to write a review of Tangled",
  );
  assertEquals(html.includes("Choose the account that will publish it"), false);
  assertStringIncludes(
    html,
    '<button type="submit" class="signin-form-submit">Continue</button>',
  );
});

Deno.test("the dialog's close button is easy to hit and its suggestions aren't cut off", async () => {
  const screens = await Deno.readTextFile(
    new URL("../static/assets/screens.css", import.meta.url),
  );
  // The space around the small glossy button answers a tap too.
  const button = screens.match(/\.window-bar > \.gel \{([^}]+)\}/)?.[1] ?? "";
  const reach = screens.match(/\.window-bar > \.gel::after \{([^}]+)\}/)?.[1] ??
    "";
  const height = Number(button.match(/min-height: ([\d.]+)rem/)?.[1]);
  const extra = Number(reach.match(/inset: -([\d.]+)rem/)?.[1]);
  assertEquals((height + 2 * extra) * 16 >= 44, true);
  const backdrop = screens.match(/\n\.modal-backdrop \{([^}]+)\}/)?.[1] ?? "";
  // The same window on its own page needs this too.
  const card = screens.match(
    /\n:is\(\.signin-modal-card, \[data-initial-mode="signin"\]\) \{([^}]+)\}/,
  )?.[1] ?? "";
  assertStringIncludes(backdrop, "overflow-y: auto");
  assertStringIncludes(card, "overflow: visible");
});
