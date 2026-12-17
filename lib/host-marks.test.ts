import { assert, assertEquals } from "jsr:@std/assert@1";
import { HOST_CATALOG } from "./host-catalog.ts";
import { bundledHostMark, HOST_MARKS } from "./host-marks.ts";

const icons = new URL("../static/atmosphere-app-icons/", import.meta.url);

Deno.test("every bundled host logo exists and is small", async () => {
  for (const [host, file] of HOST_MARKS) {
    const { size } = await Deno.stat(new URL(file, icons));
    assert(size > 0 && size < 12_000, `${file} is ${size} bytes`);
    assertEquals(bundledHostMark(host.toUpperCase()), file);
  }
});

Deno.test("no bundled host logo is left unused", async () => {
  const used = new Set(HOST_MARKS.values());
  for await (const { name } of Deno.readDir(new URL("hosts/", icons))) {
    assert(used.has(`hosts/${name}`), `${name} isn't used`);
  }
});

Deno.test("home servers never get a picture of the person who runs them", () => {
  for (const [host, known] of Object.entries(HOST_CATALOG)) {
    if (known.kind !== "personal" || !known.profileHandle) continue;
    // Only an account in the host's own name, such as puppydataserver.com.
    assert(
      host === known.profileHandle || host.endsWith(`.${known.profileHandle}`),
      `${host} points at ${known.profileHandle}`,
    );
  }
});
