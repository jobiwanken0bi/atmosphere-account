import { assert, assertEquals } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import type { ComponentChildren } from "preact";

// Addresses are read once, when the module loads.
const env: Record<string, string> = {
  DENO_ENV: "production",
  FRESH_PUBLIC_SITE_URL: "https://atmosphereaccount.com",
  FRESH_PUBLIC_LOGIN_URL: "https://login.atmosphereaccount.com",
  SESSION_SECRET: "x".repeat(40),
  HOST_CLAIM_EVIDENCE_SECRET: "x".repeat(40),
  ATMOSPHERE_DB_BACKEND: "turso",
  TURSO_DATABASE_URL: "file::memory:",
};
const before = new Map(
  Object.keys(env).map((name) => [name, Deno.env.get(name)]),
);
for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
const { handler } = await import("./apps/[...clientId].tsx");
const { migrate } = await import("../../../lib/db.ts");
const { saveDeveloperIdentity } = await import(
  "../../../lib/developer-app-access.ts"
);
const { registerLoginAppForOwner } = await import(
  "../../../lib/atmosphere-login.ts"
);

Deno.test("the code on an app's own page accepts logins from the login address", async () => {
  try {
    await migrate();
    const did = "did:plc:owner";
    const clientId = "https://field.example.org/client.json";
    await saveDeveloperIdentity(did, {
      name: "Field Notes",
      owner: did,
      homepage: "",
      logo: "",
      version: "",
    });
    await registerLoginAppForOwner(did, {
      clientId,
      allowedReturnUris: ["https://field.example.org/login/callback"],
    });
    const url = new URL(
      `https://atmosphereaccount.com/account/developer/apps/${
        encodeURIComponent(clientId)
      }`,
    );
    const page = await (handler as unknown as {
      GET: (ctx: unknown) => Promise<Response>;
    }).GET({
      url,
      req: new Request(url, { headers: { accept: "text/html" } }),
      params: { clientId: encodeURIComponent(clientId) },
      state: { user: { did, handle: "a.example" }, rememberedAccounts: [] },
      render: (children: ComponentChildren, init: ResponseInit) =>
        new Response(renderToString(children as never), init),
    });
    assertEquals(page.status, 200);
    const html = await page.text();
    assert(html.includes("https://login.atmosphereaccount.com"));
    // Left out, the helper trusts the login address, which is the right one.
    assert(!html.includes("atmosphereOrigin"));
    assert(!html.includes("data-atmosphere-origin"));
  } finally {
    for (const [name, value] of before) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
});
