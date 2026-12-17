import {
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import { isPlainPrimaryActivation } from "./ContextualSignInLink.tsx";
import { ContextualSignInDialogCard } from "./ContextualSignInDialog.tsx";

function activation(overrides: Partial<{
  button: number;
  defaultPrevented: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}> = {}) {
  return {
    button: 0,
    defaultPrevented: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...overrides,
  };
}

Deno.test("contextual dialog keeps modified and non-primary link activations native", () => {
  assertEquals(isPlainPrimaryActivation(activation()), true);
  assertEquals(isPlainPrimaryActivation(activation({ metaKey: true })), false);
  assertEquals(isPlainPrimaryActivation(activation({ ctrlKey: true })), false);
  assertEquals(isPlainPrimaryActivation(activation({ shiftKey: true })), false);
  assertEquals(isPlainPrimaryActivation(activation({ altKey: true })), false);
  assertEquals(isPlainPrimaryActivation(activation({ button: 1 })), false);
  assertEquals(
    isPlainPrimaryActivation(activation({ defaultPrevented: true })),
    false,
  );
});

Deno.test("contextual auth dialog has branded icon, top close, and no bottom cancel", () => {
  const html = renderToString(h(ContextualSignInDialogCard, {
    fallbackHref: "/signin",
    bodyOverride: "Choose the account that will publish this review.",
    onClose: () => {},
    returnTo: "/apps/tangled?review=compose",
    action: "review",
    capabilities: ["review"],
    targetName: "Tangled",
  }));

  assertStringIncludes(html, 'src="/union.svg');
  assertStringIncludes(html, ">Login</h2>");
  assertStringIncludes(html, 'aria-label="Close login"');
  assertStringIncludes(html, 'role="dialog"');
  assertStringIncludes(html, "auth-dialog-close");
  assertStringIncludes(
    html,
    '<button type="submit" class="signin-form-submit">Continue</button>',
  );
  assertEquals(html.includes(">Cancel<"), false);
  assertStringIncludes(html, "Create an Atmosphere Account");
});
