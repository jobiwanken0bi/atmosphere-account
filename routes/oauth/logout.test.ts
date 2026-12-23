import { assertEquals } from "jsr:@std/assert@1";
import { migrate } from "../../lib/db.ts";
import {
  buildSessionCookie,
  createSession,
  peekSessionUser,
} from "../../lib/session.ts";
import { withEnv } from "../../lib/test-env.ts";
import { handler } from "./logout.ts";

Deno.test("logging out everywhere never looks done when it wasn't", async () => {
  await withEnv({
    ATMOSPHERE_DB_BACKEND: "turso",
    TURSO_DATABASE_URL: "file::memory:",
    SESSION_SECRET: "secret",
  }, async () => {
    await migrate();
    const logIn = async (did: string) =>
      buildSessionCookie(await createSession({ did, handle: did }))
        .split(";")[0];
    const press = async (cookie: string, query = "") => {
      const url = new URL(`https://site.example/oauth/logout${query}`);
      const response = await (handler as unknown as {
        POST: (ctx: unknown) => Promise<Response>;
      }).POST({
        url,
        req: new Request(url, { method: "POST", headers: { cookie } }),
      });
      return [
        response.headers.get("location"),
        response.headers.has("set-cookie"),
      ];
    };
    const loggedIn = async (cookie: string) =>
      await peekSessionUser(
        new Request("https://site.example", { headers: { cookie } }),
      ) !== null;
    const everywhere = "?everywhere=did%3Aplc%3Aalice";
    const [phone, laptop, bob] = [
      await logIn("did:plc:alice"),
      await logIn("did:plc:alice"),
      await logIn("did:plc:bob"),
    ];

    // Another tab has switched to Bob, or logged out, since Alice's page opened.
    assertEquals(await press(bob, everywhere), ["/account", false]);
    assertEquals(await loggedIn(bob), true);
    assertEquals(await press(laptop), ["/", true]);
    assertEquals(await press(laptop, everywhere), ["/account", false]);
    assertEquals(await loggedIn(phone), true);

    const again = await logIn("did:plc:alice");
    assertEquals(await press(again, everywhere), ["/", true]);
    assertEquals(await loggedIn(phone), false);
    assertEquals(await loggedIn(bob), true);
  });
});
