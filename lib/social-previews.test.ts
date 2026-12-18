import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import sharp from "sharp";
import { docsPages } from "./platform-docs.ts";
import {
  type PreviewId,
  previewId,
  previewTitles,
  staticPreview,
} from "./social-previews.ts";

function card(path: string) {
  return previewId(new URL(path, "https://atmosphereaccount.com"));
}

Deno.test("each screen has fixed preview art and all docs share one cover", () => {
  const screens: Record<Exclude<PreviewId, "not-found">, string> = {
    home: "/",
    hosts: "/hosts/?page=2",
    create: "/signin?mode=create&next=/welcome",
    signin: "/signin?next=/account",
    login: "/login/select?client_id=private",
    welcome: "/welcome",
    account: "/account",
    developer: "/account/developer/apps",
    "app-settings": "/account/developer/apps/example/123",
    "claim-host": "/hosts/claim",
    "verify-host": "/hosts/test.example/claim",
    "register-host": "/hosts/register",
    "manage-host": "/hosts/test.example/manage/",
    "host-scenarios": "/dev/host-claim",
    "login-demo": "/examples/atmosphere-login/app",
    "login-callback": "/examples/atmosphere-login/callback?mode=popup",
    privacy: "/privacy/",
    terms: "/terms",
    admin: "/admin",
    "admin-icons": "/admin/icon-access",
    "admin-login": "/admin/login-apps",
    "admin-takedowns": "/admin/takedowns",
    docs: "/docs",
  };
  for (const [id, path] of Object.entries(screens)) {
    assertEquals(card(path), id, path);
  }
  for (const { slug } of docsPages) {
    assertEquals(card("/docs/" + slug), "docs", slug);
  }
  assertEquals(card("/hosts/unknown.example"), "hosts");
  assertEquals(card("/unknown"), "home");
});

Deno.test("published previews match the advertised format and dimensions", async () => {
  const files = new Set<string>();
  for (const id of Object.keys(previewTitles) as PreviewId[]) {
    const { path, type, alt, label } = staticPreview(id);
    assert(!files.has(path), path);
    files.add(path);
    assertStringIncludes(alt, label);
    const image = await Deno.readFile(
      new URL("../static" + path, import.meta.url),
    );
    const { width, height, format } = await sharp(image).metadata();
    assertEquals([width, height, "image/" + format], [1200, 630, type], path);
    assert(image.length < 1000000, `${path} is ${image.length} bytes`);
  }
});
