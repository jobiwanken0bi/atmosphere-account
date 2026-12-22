import { assertEquals } from "jsr:@std/assert@1";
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
