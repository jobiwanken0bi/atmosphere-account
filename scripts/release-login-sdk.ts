/** Freeze the current login script and server helper as a new version.
 *
 *   deno task login:release
 *
 * First raise the version in `static/atmosphere-login.js` and in the first line
 * of `static/atmosphere-login-server.js`. Released files are never rewritten. */
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

const FILES = ["atmosphere-login.js", "atmosphere-login-server.js"] as const;
const RELEASE_FILE = "lib/atmosphere-login-release.ts";

const source = await Deno.readTextFile(`static/${FILES[0]}`);
const version = source.match(/const VERSION = "(\d+\.\d+\.\d+)"/)?.[1];
if (!version) throw new Error("static/atmosphere-login.js has no version");
const helper = await Deno.readTextFile(`static/${FILES[1]}`);
if (!helper.includes(`Login with Atmosphere ${version},`)) {
  throw new Error(`static/${FILES[1]} doesn't say it is version ${version}`);
}

const folder = `static/sdk/${version}`;
await Deno.mkdir(folder, { recursive: true });
let release = await Deno.readTextFile(RELEASE_FILE);
for (const file of FILES) {
  const bytes = await Deno.readFile(`static/${file}`);
  const released = await Deno.readTextFile(`${folder}/${file}`).catch(() =>
    null
  );
  if (released !== null && released !== new TextDecoder().decode(bytes)) {
    throw new Error(
      `${folder}/${file} is already released. Raise the version.`,
    );
  }
  await Deno.writeFile(`${folder}/${file}`, bytes);
  const hash = encodeBase64(await crypto.subtle.digest("SHA-384", bytes));
  release = release.replace(
    new RegExp(`"${file.replaceAll(".", "\\.")}":\\s*"[^"]*"`),
    `"${file}": "sha384-${hash}"`,
  );
}
release = release.replace(/version: "[^"]*"/, `version: "${version}"`);
await Deno.writeTextFile(RELEASE_FILE, release);
await new Deno.Command(Deno.execPath(), { args: ["fmt", "-q", RELEASE_FILE] })
  .output();
console.log(`[login:release] ${version}`);
