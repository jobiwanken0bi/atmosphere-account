import { assertEquals } from "jsr:@std/assert@1";
import { generateEs256KeyPair } from "./jose.ts";

async function key(kid: string) {
  const { privateJwk, publicJwk } = await generateEs256KeyPair();
  return {
    kid,
    private: JSON.stringify(privateJwk),
    public: { ...publicJwk, kid },
  };
}

/** Settings are read once, when the site starts, so each set needs its own. */
async function problemWith(settings: Record<string, string>): Promise<string> {
  const { stdout, stderr, success } = await new Deno.Command(Deno.execPath(), {
    args: [
      "eval",
      "--cached-only",
      `const { loginProblem } = await import(${
        JSON.stringify(new URL("./login-self-check.ts", import.meta.url).href)
      });
      console.log(await loginProblem());`,
    ],
    clearEnv: true,
    env: {
      HOME: Deno.env.get("HOME") ?? "",
      PATH: Deno.env.get("PATH") ?? "",
      ...(Deno.env.get("DENO_DIR")
        ? { DENO_DIR: Deno.env.get("DENO_DIR")! }
        : {}),
      DENO_ENV: "production",
      NO_COLOR: "1",
      ...settings,
    },
    stdout: "piped",
    stderr: "piped",
  }).output();
  const log = new TextDecoder().decode(stderr);
  if (!success) throw new Error(log);
  for (const value of Object.values(settings)) {
    if (value && log.includes(value)) {
      throw new Error("a setting reached the log");
    }
  }
  return new TextDecoder().decode(stdout).trim();
}

Deno.test("the login self-check catches settings that would fail every login", async () => {
  const [host, link, other] = await Promise.all([
    key("host"),
    key("link"),
    key("other"),
  ]);
  const one = {
    SESSION_SECRET: "a-session-secret-of-at-least-32-bytes",
    OAUTH_PRIVATE_JWK: host.private,
    OAUTH_PUBLIC_JWK: JSON.stringify(host.public),
    OAUTH_KID: host.kid,
  };
  const two = {
    ...one,
    LOGIN_SELECTION_PRIVATE_JWK: link.private,
    LOGIN_SELECTION_PUBLIC_JWK: JSON.stringify({
      keys: [link.public, other.public],
    }),
    LOGIN_SELECTION_KID: link.kid,
  };
  const changing = {
    ...one,
    OAUTH_PUBLIC_JWK: JSON.stringify({ keys: [host.public, other.public] }),
    OAUTH_PREVIOUS_PRIVATE_JWK: other.private,
    OAUTH_PREVIOUS_KID: other.kid,
  };
  const cases: [string, Record<string, string>, string][] = [
    ["a new host key next to the old one", changing, "null"],
    ["the old host key put back, with the leftovers", {
      ...changing,
      OAUTH_PRIVATE_JWK: other.private,
      OAUTH_KID: other.kid,
    }, "null"],
    ...([
      ["the old key without its ID", { OAUTH_PREVIOUS_KID: "" }],
      ["an old key ID on its own", { OAUTH_PREVIOUS_PRIVATE_JWK: "" }],
      ["the new key's ID on the old key", { OAUTH_PREVIOUS_KID: host.kid }],
      ["the public half of the old key", {
        OAUTH_PREVIOUS_PRIVATE_JWK: JSON.stringify(other.public),
      }],
      ["an old key that's no longer published", {
        OAUTH_PUBLIC_JWK: one.OAUTH_PUBLIC_JWK,
      }],
    ] as [string, Record<string, string>][]).map((
      [name, mistake],
    ): [string, Record<string, string>, string] => [
      name,
      { ...changing, ...mistake },
      "oauth_previous_key_invalid",
    ]),
    ["one key for both", one, "null"],
    ["one key that was published without its ID", {
      ...one,
      OAUTH_PUBLIC_JWK: JSON.stringify({ ...host.public, kid: undefined }),
    }, "oauth_key_invalid"],
    ["a key for each", two, "null"],
    ["a new key's public half first", {
      ...one,
      LOGIN_SELECTION_PUBLIC_JWK: JSON.stringify(link.public),
    }, "null"],
    [
      "no session secret",
      { ...one, SESSION_SECRET: "" },
      "login_secrets_invalid",
    ],
    [
      "a broken storage key",
      { ...one, OAUTH_STORAGE_KEYS: "short" },
      "login_secrets_invalid",
    ],
    ["no keys", { SESSION_SECRET: one.SESSION_SECRET }, "oauth_key_invalid"],
    [
      "a host key ID nobody can look up",
      { ...one, OAUTH_KID: "typo" },
      "oauth_key_invalid",
    ],
    [
      "halves from two host keys",
      { ...one, OAUTH_PRIVATE_JWK: other.private },
      "oauth_key_invalid",
    ],
    [
      "half a host key",
      { ...one, OAUTH_PRIVATE_JWK: host.private.slice(0, 40) },
      "oauth_key_invalid",
    ],
    [
      "a login key without its ID",
      { ...two, LOGIN_SELECTION_KID: "" },
      "login_selection_key_incomplete",
    ],
    [
      "a login key ID nobody can look up",
      { ...two, LOGIN_SELECTION_KID: "typo" },
      "login_selection_key_invalid",
    ],
    [
      "halves from two login keys",
      { ...two, LOGIN_SELECTION_KID: other.kid },
      "login_selection_key_invalid",
    ],
  ];
  const results = await Promise.all(
    cases.map(async ([name, settings]) => [name, await problemWith(settings)]),
  );
  assertEquals(results, cases.map(([name, , expected]) => [name, expected]));
});
