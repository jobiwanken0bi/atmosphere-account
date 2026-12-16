import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { renderToString } from "preact-render-to-string";
import PickerAccountRow from "./PickerAccountRow.tsx";

function row(pdsUrl: string | null, handle = "example.com") {
  return renderToString(
    <PickerAccountRow
      account={{
        did: "did:plc:test",
        handle,
        pdsUrl,
        selectionPath: "/login/select?selection=example",
      }}
      appName="Example app"
    />,
  );
}

Deno.test("a custom handle gets the host of its saved server without exposing the PDS", () => {
  const html = row("https://shimeji.us-east.host.bsky.network");
  assertStringIncludes(html, "Hosted by Bluesky");
  assertStringIncludes(html, "login-picker-host-badge");
  assertStringIncludes(html, "<svg");
  assertStringIncludes(html, "example.com");
  assertEquals(html.includes("shimeji"), false);
  assertEquals(html.match(/<a /g)?.length, 1);
  assertStringIncludes(html, 'href="/login/select?selection=example"');
});

Deno.test("known host aliases use local artwork or a named initial", () => {
  const blacksky = row("https://blacksky.app/");
  assertStringIncludes(blacksky, "Hosted by Blacksky");
  assertStringIncludes(blacksky, "/atmosphere-app-icons/blacksky.jpg");
  const eurosky = row("https://eurosky.social");
  assertStringIncludes(eurosky, "Hosted by Eurosky");
  assertStringIncludes(eurosky, "/atmosphere-app-icons/eurosky.png");
});

Deno.test("missing and unrecognized PDS hints stay unbadged even with a branded handle", () => {
  for (
    const endpoint of [
      null,
      "",
      "bsky.social",
      "https://pds.example.com",
      "https://bsky.network.example.com",
      "https://bsky.social@other.example",
      "http://bsky.social",
      "https://bsky.social:8443",
      "https://bsky.social/other",
    ]
  ) {
    const html = row(endpoint, "alice.bsky.social");
    assertEquals(html.includes("login-picker-host-badge"), false);
    assertEquals(html.includes("Hosted by"), false);
    assertStringIncludes(html, "Use this account with Example app");
  }
});
