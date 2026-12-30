import { assert, assertEquals } from "jsr:@std/assert@1";
import { HOST_CATALOG } from "./host-catalog.ts";
import { bundledHostMark, HOST_MARKS } from "./host-marks.ts";
import { hostPictures } from "./host-pictures.ts";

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

Deno.test("a home server's picture never follows its owner's profile", () => {
  const [host, known] = Object.entries(HOST_CATALOG).find(([host, known]) =>
    known.kind === "personal" && known.avatar && !bundledHostMark(host)
  )!;
  const avatarUrl = "https://cdn.bsky.app/img/avatar/plain/did:plc:me/photo";
  const checked =
    `https://cdn.bsky.app/img/avatar_thumbnail/plain/${known.avatar}`;
  assertEquals(
    hostPictures({ host, avatarUrl, verificationStatus: "observed" }),
    [checked],
  );
  assertEquals(
    hostPictures({
      host: "pds.solo.example",
      avatarUrl,
      verificationStatus: "observed",
    }),
    [avatarUrl],
  );
  // Once it's theirs to describe, the picture is theirs too.
  assertEquals(
    hostPictures({ host, avatarUrl, verificationStatus: "claimed" }),
    [avatarUrl],
  );
  assertEquals(
    hostPictures({ host, avatarUrl: null, verificationStatus: "claimed" }),
    [],
  );
});

Deno.test("other hosts show their latest picture, then the one we checked", () => {
  const [host, known] = Object.entries(HOST_CATALOG).find(([host, known]) =>
    known.kind !== "personal" && known.avatar && !known.apps &&
    !bundledHostMark(host)
  )!;
  const avatarUrl = "https://cdn.bsky.app/img/avatar/plain/did:plc:host/new";
  const checked =
    `https://cdn.bsky.app/img/avatar_thumbnail/plain/${known.avatar}`;
  assertEquals(
    hostPictures({ host, avatarUrl, verificationStatus: "observed" }),
    [avatarUrl, checked],
  );
  assertEquals(
    hostPictures({ host, avatarUrl: null, verificationStatus: "observed" }),
    [checked],
  );
});
