import {
  isAllowedLoginHostPathForTest,
  usesSeparateLoginDomain,
} from "./login-domain.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}, got ${String(actual)}`);
  }
}

Deno.test("login domain serves generated picker assets in place", () => {
  assertEquals(isAllowedLoginHostPathForTest("/assets/client-entry.js"), true);
  assertEquals(isAllowedLoginHostPathForTest("/login-handoff.js"), true);
  assertEquals(
    isAllowedLoginHostPathForTest("/atmosphere-app-icons/eurosky.png"),
    true,
  );
  assertEquals(isAllowedLoginHostPathForTest("/submit-once.js"), true);
  assertEquals(isAllowedLoginHostPathForTest("/nav-scroll.js"), true);
  assertEquals(isAllowedLoginHostPathForTest("/account-images.js"), true);
  assertEquals(isAllowedLoginHostPathForTest("/submit-once.js/other"), false);
  assertEquals(isAllowedLoginHostPathForTest("/oauth/create"), true);
  assertEquals(isAllowedLoginHostPathForTest("/passkeys"), false);
  assertEquals(isAllowedLoginHostPathForTest("/api/passkeys"), false);
  assertEquals(
    isAllowedLoginHostPathForTest("/api/login/passkeys/options"),
    false,
  );
  assertEquals(
    isAllowedLoginHostPathForTest(
      "/assets/fresh-island__SignInForm-B3cwBuRQ.js",
    ),
    true,
  );
});

Deno.test("login domain still redirects ordinary app pages", () => {
  assertEquals(isAllowedLoginHostPathForTest("/apps"), false);
  assertEquals(isAllowedLoginHostPathForTest("/account"), false);
  assertEquals(isAllowedLoginHostPathForTest("/hosts/bsky.network"), false);
  assertEquals(isAllowedLoginHostPathForTest("/terms"), false);
  assertEquals(isAllowedLoginHostPathForTest("/privacy"), false);
});

Deno.test("login signup search stays on origin without admitting other login APIs", () => {
  assertEquals(isAllowedLoginHostPathForTest("/api/login/account-hosts"), true);
  assertEquals(
    isAllowedLoginHostPathForTest("/api/login/account-hosts/other"),
    false,
  );
  assertEquals(isAllowedLoginHostPathForTest("/api/login/admin"), false);
});

Deno.test("login handle typeahead stays on origin with an exact public endpoint", () => {
  assertEquals(isAllowedLoginHostPathForTest("/api/identity/preview"), true);
  assertEquals(
    isAllowedLoginHostPathForTest("/api/identity/preview/other"),
    false,
  );
  assertEquals(isAllowedLoginHostPathForTest("/api/identity/admin"), false);
});

Deno.test("single-origin deployments do not enforce login-host routing", () => {
  assertEquals(
    usesSeparateLoginDomain(
      "http://127.0.0.1:5173",
      "http://127.0.0.1:5173",
    ),
    false,
  );
  assertEquals(
    usesSeparateLoginDomain(
      "https://atmosphereaccount.com",
      "https://login.atmosphereaccount.com",
    ),
    true,
  );
});

Deno.test("login domain exposes only the public health endpoints", () => {
  assertEquals(isAllowedLoginHostPathForTest("/api/health"), true);
  assertEquals(isAllowedLoginHostPathForTest("/api/health/ready"), true);
  assertEquals(isAllowedLoginHostPathForTest("/api/health/serving"), true);
  assertEquals(isAllowedLoginHostPathForTest("/api/health/internal"), false);
});
