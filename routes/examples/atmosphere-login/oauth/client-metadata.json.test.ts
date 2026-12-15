import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handler } from "./client-metadata.json.ts";

Deno.test("reference OAuth metadata uses the origin root and exact callback", async () => {
  const url = new URL(
    "https://preview.example/examples/atmosphere-login/oauth/client-metadata.json",
  );
  const get = handler.GET!;
  const response = await get(
    { req: new Request(url), url } as unknown as Parameters<typeof get>[0],
  );
  const body = await response.json() as {
    client_id: string;
    client_uri: string;
    redirect_uris: string[];
    scope: string;
    tos_uri: string;
    policy_uri: string;
  };

  assertEquals(body.client_id, url.href);
  assertEquals(body.client_uri, "https://preview.example/");
  assertEquals(body.redirect_uris, [
    "https://preview.example/examples/atmosphere-login/oauth/callback",
  ]);
  assertEquals(body.scope, "atproto");
  assertEquals(body.tos_uri, "https://atmosphereaccount.com/terms");
  assertEquals(body.policy_uri, "https://atmosphereaccount.com/privacy");
});
