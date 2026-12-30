import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { showOurPageFirst, startedHere } from "./started-here.ts";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
const OLD_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1";

function visit(headers: Record<string, string>, method = "GET"): Request {
  return new Request("https://atmosphereaccount.com/oauth/create", {
    method,
    headers,
  });
}

Deno.test("only a person on our own page starts a login", () => {
  const page = { "user-agent": CHROME, accept: "text/html,*/*;q=0.8" };
  assertEquals(
    startedHere(visit({ ...page, "sec-fetch-site": "same-origin" })),
    true,
  );
  for (const site of ["cross-site", "same-site", "none"]) {
    assertEquals(
      startedHere(visit({ ...page, "sec-fetch-site": site })),
      false,
    );
  }
});

Deno.test("an old browser that can't say where it came from still works", () => {
  const headers = { "user-agent": OLD_IPHONE, accept: "text/html,*/*;q=0.8" };
  assertEquals(startedHere(visit(headers)), true);
});

Deno.test("crawlers never start a login, whatever they call themselves", () => {
  const html = { accept: "text/html" };
  const meta =
    `${CHROME} (compatible; meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))`;
  assertEquals(startedHere(visit({ ...html, "user-agent": meta })), false);
  assertEquals(startedHere(visit({ ...html, "user-agent": CHROME })), false);
  assertEquals(startedHere(visit({ "user-agent": OLD_IPHONE })), false);
  assertEquals(startedHere(visit(html)), false);
});

Deno.test("an app's own tests can press our buttons", () => {
  const agent = CHROME.replace("Chrome/", "HeadlessChrome/");
  const from = (site?: string) =>
    startedHere(visit({
      "user-agent": agent,
      accept: "text/html",
      ...(site ? { "sec-fetch-site": site } : {}),
    }));
  assertEquals(from("same-origin"), true);
  assertEquals(from("cross-site"), false);
  assertEquals(from(), false);
});

Deno.test("forms are left to the CSRF check", () => {
  assertEquals(
    startedHere(visit({ "sec-fetch-site": "cross-site" }, "POST")),
    true,
  );
});

Deno.test("asking for only the headers doesn't start a login either", () => {
  assertEquals(
    startedHere(visit({ "user-agent": "bingbot/2.0" }, "HEAD")),
    false,
  );
});

Deno.test("a browser inside another app gets through on the second press", () => {
  const page = { "user-agent": CHROME, "sec-fetch-site": "none" };
  assertEquals(startedHere(visit(page)), false);
  const shown = showOurPageFirst(visit(page), "/signin?handle=a.example");
  const cookie = shown.headers.get("set-cookie")!.split(";")[0];
  assertEquals(startedHere(visit({ ...page, cookie })), true);

  const elsewhere = { ...page, "sec-fetch-site": "cross-site" };
  assertEquals(startedHere(visit({ ...elsewhere, cookie })), false);
  assertEquals(
    showOurPageFirst(visit(elsewhere), "/signin").headers.get("set-cookie"),
    null,
  );
});

Deno.test("a CUBOT phone is not a crawler", () => {
  const agent = CHROME.replace(
    "Windows NT 10.0; Win64; x64",
    "Linux; CUBOT X30",
  );
  assertEquals(
    startedHere(
      visit({ "user-agent": agent, "sec-fetch-site": "same-origin" }),
    ),
    true,
  );
});
