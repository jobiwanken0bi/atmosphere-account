import { assertEquals } from "jsr:@std/assert@1";
import { logsInHere, WELCOME_PATH } from "./welcome.ts";

Deno.test("only people who came to run something are logged in", () => {
  // Choosing an account for an app, or creating one on the way there.
  assertEquals(logsInHere({ continuation: "login_selection" }), false);
  assertEquals(
    logsInHere({ continuation: "login_selection", mode: "create" }),
    false,
  );
  // Creating an account to use in apps.
  assertEquals(logsInHere({ mode: "create", returnTo: WELCOME_PATH }), false);

  // Creating one partway through a claim, which needs it next.
  assertEquals(
    logsInHere({ mode: "create", returnTo: "/hosts/pds.example/claim" }),
    true,
  );
  assertEquals(logsInHere({ returnTo: "/account" }), true);
  // Nobody is kept out by asking to land on the welcome page.
  assertEquals(logsInHere({ returnTo: WELCOME_PATH }), true);
});
