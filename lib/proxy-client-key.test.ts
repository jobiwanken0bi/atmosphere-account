import {
  bestEffortCallerAddress,
  callerRequestIdentity,
  createProxyClientKey,
  PROXY_CLIENT_KEY_HEADER,
  readProxyClientKey,
} from "./proxy-client-key.ts";
import { withEnv } from "./test-env.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}, got ${String(actual)}`);
  }
}

const options = {
  now: 1_700_000_000_000,
  identitySecret: "identity-secret",
  signingSecret: "signing-secret",
};

Deno.test("proxy client keys are opaque, signed, and stable for one caller", async () => {
  const headers = new Headers({ "x-forwarded-for": "203.0.113.10" });
  const first = await createProxyClientKey(headers, options);
  const second = await createProxyClientKey(headers, options);
  assertEquals(first, second);
  assertEquals(first.includes("203.0.113.10"), false);

  const request = new Request("https://appview.example/account", {
    headers: { [PROXY_CLIENT_KEY_HEADER]: first },
  });
  const key = await readProxyClientKey(request, options);
  assertEquals(typeof key, "string");
  assertEquals(key?.length, 43);
  assertEquals(
    await callerRequestIdentity(request, options),
    `edge:${key}`,
  );
});

Deno.test("proxy client keys reject forgery, wrong secrets, and expiry", async () => {
  const token = await createProxyClientKey(
    new Headers({ "x-real-ip": "198.51.100.20" }),
    options,
  );
  const forged = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
  const request = (value: string) =>
    new Request("https://appview.example/account", {
      headers: { [PROXY_CLIENT_KEY_HEADER]: value },
    });

  assertEquals(await readProxyClientKey(request(forged), options), null);
  assertEquals(
    await readProxyClientKey(request(token), {
      ...options,
      signingSecret: "other-secret",
    }),
    null,
  );
  assertEquals(
    await readProxyClientKey(request(token), {
      ...options,
      now: options.now + 121_000,
    }),
    null,
  );
});

Deno.test("proxy client keys from a server still on the old secret count", async () => {
  await withEnv({ SESSION_SECRET: "old" }, async () => {
    const request = new Request("https://appview.example/account", {
      headers: {
        [PROXY_CLIENT_KEY_HEADER]: await createProxyClientKey(new Headers()),
      },
    });
    Deno.env.set("SESSION_SECRET", "new");
    assertEquals(await readProxyClientKey(request), null);
    await withEnv({ SESSION_SECRET_PREVIOUS: "old" }, async () => {
      assertEquals((await readProxyClientKey(request))?.length, 43);
    });
  });
});

Deno.test("untrusted direct appview requests cannot vary identity with forwarded headers", async () => {
  const first = new Request(
    "https://appview.example/api/login/selection",
    {
      headers: { "x-forwarded-for": "198.51.100.1" },
    },
  );
  const second = new Request(
    "https://appview.example/api/login/selection",
    {
      headers: { "x-forwarded-for": "198.51.100.2" },
    },
  );
  assertEquals(
    await callerRequestIdentity(first, options),
    "network:untrusted-direct",
  );
  assertEquals(
    await callerRequestIdentity(second, options),
    "network:untrusted-direct",
  );
});

Deno.test("visitors behind our own HTTPS proxy each get their own limit", async () => {
  // Railway ends HTTPS first, so our own address reaches us as http.
  const from = (address: string) =>
    callerRequestIdentity(
      new Request("http://atmosphereaccount.com/oauth/login", {
        headers: { "x-forwarded-for": address },
      }),
      options,
    );
  assertEquals(
    await from("198.51.100.1") === await from("198.51.100.2"),
    false,
  );
  assertEquals(await from("198.51.100.1"), await from("198.51.100.1"));
});

Deno.test("on Railway a made-up forwarded address changes nothing", () => {
  const address = (forwarded: string, railway: boolean) =>
    bestEffortCallerAddress(
      new Headers({ "x-forwarded-for": forwarded, "x-real-ip": "203.0.113.9" }),
      railway,
    );
  assertEquals(address("1.1.1.1", true), "203.0.113.9");
  assertEquals(address("2.2.2.2, 203.0.113.9", true), "203.0.113.9");
  assertEquals(address("1.1.1.1", false), "1.1.1.1");
});

Deno.test("one IPv6 network counts as one visitor", () => {
  const network = (address: string) =>
    bestEffortCallerAddress(new Headers({ "x-real-ip": address }), true);
  assertEquals(network("2001:db8:1:2::1"), "2001:db8:1:2::/64");
  assertEquals(network("2001:0DB8:0001:0002:9:8:7:6"), "2001:db8:1:2::/64");
  assertEquals(network("2001:db8::1"), "2001:db8:0:0::/64");
  assertEquals(network("::1"), "0:0:0:0::/64");
  assertEquals(network("::ffff:203.0.113.9"), "203.0.113.9");
});
