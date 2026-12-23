import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { renderToString } from "preact-render-to-string";
import { readSignInAuthorizationRequest } from "../routes/signin.tsx";
import Footer from "./Footer.tsx";

Deno.test("every footer has a way back in for people who run a host", () => {
  for (const variant of ["default", "compact"] as const) {
    const html = renderToString(<Footer variant={variant} />);
    const href = html.match(/href="([^"]+)"[^>]*>Host Login</)?.[1];
    assert(href, variant);
    // A button next to the way back up, not one more link in the row.
    assertEquals(html.split("Host Login").length, 2, variant);
    assert(html.indexOf("Host Login") > html.indexOf("</nav>"), variant);
    const request = readSignInAuthorizationRequest(
      new URL(href.replaceAll("&amp;", "&"), "https://atmosphere.invalid"),
    );
    assertEquals(request.next, "/account");
    assertEquals(request.action, "host_manage");
    // Asked for once, so saving a change never needs a second approval.
    assertEquals([...request.capabilities].sort(), ["host", "media"]);
  }
});
