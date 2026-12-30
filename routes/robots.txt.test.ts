import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { robotsFor } from "./robots.txt.ts";

const SITE = "https://atmosphereaccount.com";

Deno.test("crawlers are kept out of logins but not off the site", () => {
  const rules = robotsFor(
    new URL(`http://atmosphereaccount.com/robots.txt`),
    SITE,
  );
  assertEquals(rules.includes("Disallow: /oauth/\n"), true);
  assertEquals(rules.includes("Disallow: /signin\n"), true);
  assertEquals(rules.includes("Disallow: /\n"), false);
});

Deno.test("copies of the site on other addresses aren't crawled at all", () => {
  for (
    const host of [
      "login.atmosphereaccount.com",
      "web-production.up.railway.app",
    ]
  ) {
    assertEquals(
      robotsFor(new URL(`https://${host}/robots.txt`), SITE),
      "User-agent: *\nDisallow: /\n",
    );
  }
});
