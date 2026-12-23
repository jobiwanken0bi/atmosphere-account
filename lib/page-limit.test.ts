import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { pageLimitMiddleware } from "./page-limit.ts";

const visit = async (path: string, address: string) => {
  const url = new URL(path, "http://localhost:8000");
  const response = await pageLimitMiddleware(
    {
      req: new Request(url, { headers: { "x-real-ip": address } }),
      url,
      next: () => Promise.resolve(new Response("a page")),
      // deno-lint-ignore no-explicit-any
    } as any,
  ) as Response;
  return { status: response.status, response, text: await response.text() };
};

Deno.test("one address can't keep the server busy drawing pages", async () => {
  const flood = await Promise.all(
    Array.from({ length: 320 }, () => visit("/", "198.51.100.7")),
  );
  const refused = flood.filter(({ status }) => status === 429);
  // It fills up again a little while this runs.
  assertEquals(refused.length > 0 && refused.length <= 20, true);
  assertStringIncludes(refused[0].text, "Wait a few seconds");
  assertEquals(refused[0].response.headers.get("retry-after"), "10");

  // The picker counts too. Nobody else notices, and servers aren't pages.
  assertEquals((await visit("/login/select", "198.51.100.7")).status, 429);
  assertEquals((await visit("/hosts/x.json", "198.51.100.7")).status, 429);
  assertEquals((await visit("/", "198.51.100.8")).status, 200);
  for (
    const path of [
      "/oauth/jwks.json",
      "/oauth/client-metadata.json",
      "/login/jwks.json",
      "/examples/atmosphere-login/client-metadata.json",
      "/examples/atmosphere-login/oauth/client-metadata.json",
      "/.well-known/atmosphere-login.json",
      "/api/health/ready",
      "/api/login/selection",
      "/api/registry/avatar/did:plc:alice",
    ]
  ) assertEquals((await visit(path, "198.51.100.7")).status, 200, path);
});
