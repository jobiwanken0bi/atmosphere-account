import { assert, assertEquals } from "jsr:@std/assert@1";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";
import {
  LOGIN_SDK_RELEASE,
  type LoginSdkFile,
  loginSdkPath,
} from "./atmosphere-login-release.ts";

Deno.test("the frozen version is the current one, and its integrity value is right", async () => {
  for (const [file, integrity] of Object.entries(LOGIN_SDK_RELEASE.integrity)) {
    const frozen = await Deno.readFile(
      `static${loginSdkPath(file as LoginSdkFile)}`,
    );
    const current = await Deno.readFile(`static/${file}`);
    assertEquals(
      new TextDecoder().decode(current),
      new TextDecoder().decode(frozen),
      `${file} changed. Raise its version, then run \`deno task login:release\`.`,
    );
    const hash = await crypto.subtle.digest("SHA-384", frozen);
    assertEquals(integrity, `sha384-${encodeBase64(hash)}`);
  }
});

Deno.test("everything people copy pins the current version, and says how to check it", async () => {
  const { version, integrity } = LOGIN_SDK_RELEASE;
  let pinned = 0;
  for (const folder of ["docs", "examples", "static/examples"]) {
    for await (const file of filesIn(folder)) {
      const text = await Deno.readTextFile(file);
      assertEquals(
        /<script[^>]*atmosphere-login\.js(?![^>]*integrity=)/i.test(text),
        false,
        `${file} loads the script without checking it`,
      );
      for (
        const [, used, name] of text.matchAll(
          /\/sdk\/([\d.]+)\/(atmosphere-login(?:-server)?\.js)/g,
        )
      ) {
        pinned++;
        assertEquals(used, version, file);
        const hash = integrity[name as LoginSdkFile].replace("sha384-", "");
        assert(text.includes(hash), `${file} has the wrong hash for ${name}`);
      }
    }
  }
  assert(pinned >= 5);
});

async function* filesIn(folder: string): AsyncGenerator<string> {
  for await (const entry of Deno.readDir(folder)) {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory) yield* filesIn(path);
    else if (/\.(md|tsx?|js|html|py)$/.test(entry.name)) yield path;
  }
}
