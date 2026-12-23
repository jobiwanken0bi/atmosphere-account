import { assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.test("the shared window has the main landmark", async () => {
  const source = await Deno.readTextFile(
    new URL("../components/SkyScreen.tsx", import.meta.url),
  );
  assertStringIncludes(
    source,
    '<main class="page page-screen page-wallpaper" id="main-content">',
  );
});

Deno.test("public app and host management surfaces expose a main landmark", async () => {
  for (
    const path of [
      "./hosts/[host].tsx",
      "./hosts/[host]/manage.tsx",
      "./hosts/claim.tsx",
      "./hosts/register.tsx",
      "./hosts/[host]/claim.tsx",
      "./account/index.tsx",
      "./account/developer/apps.tsx",
      "./examples/atmosphere-login/app.tsx",
      "./examples/atmosphere-login/callback.tsx",
    ]
  ) {
    const source = await Deno.readTextFile(new URL(path, import.meta.url));
    assertStringIncludes(source, "<SkyScreen", path);
  }
  assertStringIncludes(
    await Deno.readTextFile(new URL("./hosts.tsx", import.meta.url)),
    'id="main-content"',
  );
  // One environment's page borrows the screen, and its landmark, from apps.tsx.
  assertStringIncludes(
    await Deno.readTextFile(
      new URL("./account/developer/apps/[...clientId].tsx", import.meta.url),
    ),
    "<DeveloperScreen",
  );
});

Deno.test("shared docs layout exposes the primary content landmark", async () => {
  const source = await Deno.readTextFile(
    new URL("../components/DocsLayout.tsx", import.meta.url),
  );
  assertStringIncludes(source, '<main id="main-content"', "DocsLayout.tsx");
});

Deno.test("shared legal layout exposes the primary content landmark", async () => {
  const source = await Deno.readTextFile(
    new URL("../components/LegalPage.tsx", import.meta.url),
  );
  assertStringIncludes(source, '<main id="main-content"', "LegalPage.tsx");
});

Deno.test("admin pages expose the primary content landmark", async () => {
  for (
    const path of [
      "./admin/index.tsx",
      "./admin/takedowns.tsx",
      "./admin/login-apps.tsx",
      "./admin/login-apps/all.tsx",
      "./admin/icon-access.tsx",
    ]
  ) {
    const source = await Deno.readTextFile(new URL(path, import.meta.url));
    assertStringIncludes(source, "<SkyScreen", path);
  }
});
