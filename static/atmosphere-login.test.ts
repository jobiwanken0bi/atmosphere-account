function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}, got ${String(actual)}`);
  }
}

interface MockStorage {
  readonly length: number;
  getItem(key: string): string | null;
  key(index: number): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

type AtmosphereLoginGlobal = {
  continueWithAtmosphere(options: {
    clientId: string;
    returnUri: string;
    state?: string;
    scope?: string;
    create?: boolean;
    signup?: boolean;
    atmosphereOrigin?: string;
    popup?: boolean;
  }): { state: string; url: string };
  consumeSelection(options?: {
    clientId?: string;
    clearUrl?: boolean;
    expectedState?: string;
    onCancel?: () => void;
  }): {
    token: string;
    state: string;
    clientId: string;
    did: string | null;
    handle: string | null;
    signupHost: string | null;
    issuer: string | null;
  } | null;
};

/** The app serves the script itself, unless a test says otherwise. */
function scriptTag(attributes: Record<string, string> = {}) {
  return {
    src: "https://app.example/js/atmosphere-login.js",
    getAttribute: (name: string) => attributes[name] ?? null,
  };
}

async function loadBrowserSdk(
  inputUrl: string,
  overrides: Record<string, unknown> = {},
): Promise<{
  login: AtmosphereLoginGlobal;
  storage: Map<string, string>;
  replacedUrl: () => string | null;
  cleanup: () => void;
}> {
  const globalKeys = [
    "document",
    "location",
    "sessionStorage",
    "history",
    "AtmosphereLogin",
    "MutationObserver",
    "addEventListener",
  ];
  const extraKeys = Object.keys(overrides);
  const allGlobalKeys = Array.from(new Set([...globalKeys, ...extraKeys]));
  const previous = new Map<PropertyKey, PropertyDescriptor | undefined>(
    allGlobalKeys.map((
      key,
    ) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  );
  const setGlobal = (key: string, value: unknown) => {
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true,
    });
  };
  const restore = () => {
    for (const key of allGlobalKeys) {
      const descriptor = previous.get(key);
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    }
  };
  let replacement: string | null = null;
  const storage = new Map<string, string>();
  const clientId = "https://app.example/client.json";
  storage.set(
    `atmosphere_login_state:${clientId}`,
    JSON.stringify({ state: "state-123", createdAt: Date.now() }),
  );
  setGlobal("document", {
    currentScript: scriptTag(),
    readyState: "complete",
    querySelectorAll: () => [],
  });
  setGlobal(
    "MutationObserver",
    class {
      observe() {}
    },
  );
  setGlobal("addEventListener", () => {});
  setGlobal("location", { href: inputUrl });
  setGlobal(
    "sessionStorage",
    {
      get length() {
        return storage.size;
      },
      getItem: (key: string) => storage.get(key) ?? null,
      key: (index: number) => [...storage.keys()][index] ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    } satisfies MockStorage,
  );
  setGlobal("history", {
    state: { app: "state" },
    replaceState: (_state: unknown, _title: string, url: string) => {
      replacement = url;
    },
  });
  for (const [key, value] of Object.entries(overrides)) {
    setGlobal(key, value);
  }

  try {
    const source = await Deno.readTextFile(
      new URL("./atmosphere-login.js", import.meta.url),
    );
    Function(source)();
    return {
      login: (globalThis as typeof globalThis & {
        AtmosphereLogin: AtmosphereLoginGlobal;
      }).AtmosphereLogin,
      storage,
      replacedUrl: () => replacement,
      cleanup: restore,
    };
  } catch (err) {
    restore();
    throw err;
  }
}

Deno.test("browser SDK consumeSelection clears token-bearing URL params by default", async () => {
  const clientId = "https://app.example/client.json";
  const sdk = await loadBrowserSdk(
    `https://app.example/callback?existing=1&selection_token=token-123&client_id=${
      encodeURIComponent(clientId)
    }&state=state-123&did=did%3Aplc%3Aexample&handle=alice.example&iss=https%3A%2F%2Flogin.atmosphereaccount.com#done`,
  );
  try {
    const selection = sdk.login.consumeSelection({ clientId });
    assertEquals(selection?.token, "token-123");
    assertEquals(selection?.handle, "alice.example");
    assertEquals(selection?.signupHost, null);
    assertEquals(sdk.replacedUrl(), "/callback?existing=1#done");
  } finally {
    sdk.cleanup();
  }
});

Deno.test("the button has its full name and needs nothing from our server", async () => {
  const source = await Deno.readTextFile(
    new URL("./atmosphere-login.js", import.meta.url),
  );
  assertEquals(source.includes(': "Login with Atmosphere";'), true);
  assertEquals(source.includes('? "Create an Account"'), true);
  assertEquals(/<img|createElement\("img"\)|union\.svg/.test(source), false);
  // The mark is drawn from a copy, so it has to follow the real one.
  const logo = await Deno.readTextFile(
    new URL("./union.svg", import.meta.url),
  );
  assertEquals(source.includes(logo.match(/\sd="([^"]+)"/)![1]), true);
});

Deno.test("browser SDK consumeSelection can preserve callback URL for custom routers", async () => {
  const clientId = "https://app.example/client.json";
  const sdk = await loadBrowserSdk(
    `https://app.example/callback?selection_token=token-123&client_id=${
      encodeURIComponent(clientId)
    }&state=state-123`,
  );
  try {
    const selection = sdk.login.consumeSelection({
      clientId,
      clearUrl: false,
    });
    assertEquals(selection?.token, "token-123");
    assertEquals(sdk.replacedUrl(), null);
  } finally {
    sdk.cleanup();
  }
});

Deno.test("browser SDK consumeSelection rejects callback client_id mismatch", async () => {
  const clientId = "https://app.example/client.json";
  const wrongClientId = "https://other.example/client.json";
  const sdk = await loadBrowserSdk(
    `https://app.example/callback?selection_token=token-123&client_id=${
      encodeURIComponent(wrongClientId)
    }&state=state-123`,
  );
  try {
    assertThrows(
      () => sdk.login.consumeSelection({ clientId }),
      "Login with Atmosphere client_id mismatch",
    );
  } finally {
    sdk.cleanup();
  }
});

Deno.test("browser SDK consumeSelection can bind an expected state", async () => {
  const clientId = "https://app.example/client.json";
  const sdk = await loadBrowserSdk(
    `https://app.example/callback?selection_token=token-123&client_id=${
      encodeURIComponent(clientId)
    }&state=state-123`,
  );
  try {
    assertThrows(
      () =>
        sdk.login.consumeSelection({
          clientId,
          expectedState: "state-from-app-session",
        }),
      "Login with Atmosphere state mismatch",
    );
  } finally {
    sdk.cleanup();
  }
});

Deno.test("browser SDK stores exact state keys for parallel attempts", async () => {
  const clientId = "https://app.example/client.json";
  const sdk = await loadBrowserSdk("https://app.example/start");
  try {
    sdk.login.continueWithAtmosphere({
      clientId,
      returnUri: "https://app.example/callback",
      state: "state-first",
    });
    sdk.login.continueWithAtmosphere({
      clientId,
      returnUri: "https://app.example/callback",
      state: "state-second",
    });

    assertEquals(
      sdk.storage.has(`atmosphere_login_state:${clientId}:state-first`),
      true,
    );
    assertEquals(
      sdk.storage.has(`atmosphere_login_state:${clientId}:state-second`),
      true,
    );
    assertEquals(
      JSON.parse(sdk.storage.get(`atmosphere_login_state:${clientId}`) || "{}")
        .state,
      "state-second",
    );
  } finally {
    sdk.cleanup();
  }
});

Deno.test("browser SDK consumeSelection prefers exact state over overwritten legacy state", async () => {
  const clientId = "https://app.example/client.json";
  const sdk = await loadBrowserSdk(
    `https://app.example/callback?selection_token=token-123&client_id=${
      encodeURIComponent(clientId)
    }&state=state-first`,
  );
  try {
    sdk.storage.set(
      `atmosphere_login_state:${clientId}:state-first`,
      JSON.stringify({ state: "state-first", createdAt: Date.now() - 2000 }),
    );
    sdk.storage.set(
      `atmosphere_login_state:${clientId}`,
      JSON.stringify({ state: "state-second", createdAt: Date.now() - 1000 }),
    );

    const selection = sdk.login.consumeSelection({ clientId });

    assertEquals(selection?.state, "state-first");
  } finally {
    sdk.cleanup();
  }
});

Deno.test("browser SDK prunes stale Atmosphere state before storing a new attempt", async () => {
  const clientId = "https://app.example/client.json";
  const sdk = await loadBrowserSdk("https://app.example/start");
  try {
    sdk.storage.set(
      `atmosphere_login_state:${clientId}:stale`,
      JSON.stringify({
        state: "stale",
        createdAt: Date.now() - 61 * 60 * 1000,
      }),
    );
    sdk.storage.set(
      "unrelated_state",
      JSON.stringify({
        state: "leave-me-alone",
        createdAt: Date.now() - 61 * 60 * 1000,
      }),
    );

    sdk.login.continueWithAtmosphere({
      clientId,
      returnUri: "https://app.example/callback",
      state: "fresh",
    });

    assertEquals(
      sdk.storage.has(`atmosphere_login_state:${clientId}:stale`),
      false,
    );
    assertEquals(sdk.storage.has("unrelated_state"), true);
    assertEquals(
      sdk.storage.has(`atmosphere_login_state:${clientId}:fresh`),
      true,
    );
  } finally {
    sdk.cleanup();
  }
});

Deno.test("browser SDK caps stored Atmosphere state entries", async () => {
  const clientId = "https://app.example/client.json";
  const sdk = await loadBrowserSdk("https://app.example/start");
  try {
    const now = Date.now();
    sdk.storage.delete(`atmosphere_login_state:${clientId}`);
    for (let i = 0; i < 45; i++) {
      sdk.storage.set(
        `atmosphere_login_state:${clientId}:old-${i}`,
        JSON.stringify({
          state: `old-${i}`,
          createdAt: now - 45 + i,
        }),
      );
    }

    sdk.login.continueWithAtmosphere({
      clientId,
      returnUri: "https://app.example/callback",
      state: "fresh",
    });

    const atmosphereKeys = [...sdk.storage.keys()].filter((key) =>
      key.startsWith("atmosphere_login_state:")
    );
    assertEquals(atmosphereKeys.length, 40);
    assertEquals(
      sdk.storage.has(`atmosphere_login_state:${clientId}:fresh`),
      true,
    );
    assertEquals(
      sdk.storage.has(`atmosphere_login_state:${clientId}:old-0`),
      false,
    );
  } finally {
    sdk.cleanup();
  }
});

Deno.test("browser SDK uses this tab for apps that still ask for a popup", async () => {
  const sdk = await loadBrowserSdk("https://app.example/start", {
    open: () => {
      throw new Error("A popup was opened");
    },
  });
  try {
    const { url } = sdk.login.continueWithAtmosphere({
      clientId: "https://app.example/client.json",
      returnUri: "https://app.example/callback?mode=popup",
      popup: true,
    });
    assertEquals(globalThis.location.href, url);
  } finally {
    sdk.cleanup();
  }
});

const APP = "https://app.example/client.json";
const RETURN = "https://app.example/callback";
const NOT_STARTED = "login was not started in this browser";

function answer(state: string, clientId = APP): string {
  return `${RETURN}?${new URLSearchParams({
    selection_token: "token-123",
    client_id: clientId,
    state,
    did: "did:plc:alice",
  })}`;
}

Deno.test("an app without a server can offer a new account too", async () => {
  const sdk = await loadBrowserSdk("https://app.example/start");
  try {
    const start = (how: { create?: boolean; signup?: boolean } = {}) =>
      sdk.login.continueWithAtmosphere({
        clientId: APP,
        returnUri: RETURN,
        ...how,
      });
    const asks = (how?: { create?: boolean; signup?: boolean }) => {
      const asked = new URL(start(how).url).searchParams;
      return `${asked.get("prompt")} ${asked.get("signup")}`;
    };
    assertEquals(asks(), "null null");
    assertEquals(asks({ create: false, signup: false }), "null null");
    assertEquals(asks({ create: true }), "create null");
    assertEquals(asks({ create: true, signup: true }), "create host");

    const { state } = start({ signup: true });
    globalThis.location.href = `${RETURN}?${new URLSearchParams({
      iss: "https://login.atmosphereaccount.com",
      client_id: APP,
      signup_host: "https://host.example",
      state,
      selection_token: "token-123",
    })}`;
    const selection = sdk.login.consumeSelection({ clientId: APP });
    assertEquals(selection?.signupHost, "https://host.example");
    assertEquals(selection?.did, null);
    assertEquals(sdk.replacedUrl(), "/callback");
  } finally {
    sdk.cleanup();
  }
});

Deno.test("an answer only counts in the browser that asked, once, for an hour", async () => {
  const sdk = await loadBrowserSdk("https://app.example/start");
  const start = () =>
    sdk.login.continueWithAtmosphere({ clientId: APP, returnUri: RETURN })
      .state;
  const read = () =>
    sdk.login.consumeSelection({ clientId: APP, clearUrl: false });
  const realNow = Date.now;
  try {
    // Someone else's link, while this browser has a login of its own going.
    const mine = start();
    globalThis.location.href = answer("made-up");
    assertThrows(read, NOT_STARTED);

    globalThis.location.href = answer(mine);
    assertEquals(read()?.did, "did:plc:alice");
    assertThrows(read, NOT_STARTED);
    // Back from their host to the picker, and on with another account.
    globalThis.location.href = answer(mine).replace(
      "selection_token=token",
      "selection_token=another",
    );
    assertEquals(read()?.did, "did:plc:alice");
    assertThrows(read, NOT_STARTED);
    // The first one stays used.
    globalThis.location.href = answer(mine);
    assertThrows(read, NOT_STARTED);

    sdk.storage.clear();
    globalThis.location.href = answer("made-up");
    assertThrows(read, NOT_STARTED);
    assertThrows(() => sdk.login.consumeSelection(), NOT_STARTED);

    // Time enough to make an account on the way.
    const slow = start();
    globalThis.location.href = answer(slow);
    Date.now = () => realNow() + 59 * 60 * 1000;
    assertEquals(read()?.did, "did:plc:alice");
    globalThis.location.href = answer(slow).replace("token-123", "token-456");
    Date.now = () => realNow() + 61 * 60 * 1000;
    assertThrows(read, NOT_STARTED);
  } finally {
    Date.now = realNow;
    sdk.cleanup();
  }
});

Deno.test("an app that keeps the state itself can vouch for it", async () => {
  const sdk = await loadBrowserSdk(answer("from-my-server"));
  try {
    sdk.storage.clear();
    const selection = sdk.login.consumeSelection({
      clientId: APP,
      expectedState: "from-my-server",
    });
    assertEquals(selection?.did, "did:plc:alice");
  } finally {
    sdk.cleanup();
  }
});

Deno.test("changing your mind is reported, and the address is tidied", async () => {
  const sdk = await loadBrowserSdk("https://app.example/start");
  let cancelled = 0;
  const read = () =>
    sdk.login.consumeSelection({ clientId: APP, onCancel: () => cancelled++ });
  try {
    const { state } = sdk.login.continueWithAtmosphere({
      clientId: APP,
      returnUri: RETURN,
    });
    const back = (state: string) =>
      `${RETURN}?page=2&error=access_denied&state=${state}&client_id=${
        encodeURIComponent(APP)
      }`;
    // This one is the app's own OAuth talking, so it's left alone.
    globalThis.location.href = back("not-ours");
    assertEquals(read(), null);
    assertEquals(cancelled, 0);
    assertEquals(sdk.replacedUrl(), null);

    globalThis.location.href = back(state);
    assertEquals(read(), null);
    assertEquals(cancelled, 1);
    assertEquals(sdk.replacedUrl(), "/callback?page=2");
  } finally {
    sdk.cleanup();
  }
});

Deno.test("a client ID can come back tidied", async () => {
  const clientId = "http://localhost?redirect_uri=http%3A%2F%2F127.0.0.1%2F";
  const sdk = await loadBrowserSdk("https://app.example/start");
  try {
    for (const options of [{ clientId }, undefined]) {
      const { state } = sdk.login.continueWithAtmosphere({
        clientId,
        returnUri: RETURN,
      });
      globalThis.location.href = answer(state, new URL(clientId).toString());
      assertEquals(
        sdk.login.consumeSelection(options)?.did,
        "did:plc:alice",
      );
    }
  } finally {
    sdk.cleanup();
  }
});

Deno.test("people go to the real picker wherever the script came from", async () => {
  for (
    const [attributes, picker] of [
      [{}, "https://login.atmosphereaccount.com"],
      [
        { "data-atmosphere-origin": "http://127.0.0.1:5173" },
        "http://127.0.0.1:5173",
      ],
    ] as const
  ) {
    const sdk = await loadBrowserSdk("https://app.example/start", {
      document: {
        currentScript: scriptTag(attributes),
        readyState: "complete",
        querySelectorAll: () => [],
      },
    });
    try {
      const { url } = sdk.login.continueWithAtmosphere({
        clientId: APP,
        returnUri: RETURN,
      });
      assertEquals(new URL(url).origin, picker);
    } finally {
      sdk.cleanup();
    }
  }
});

function assertThrows(fn: () => unknown, expectedMessage: string): void {
  try {
    fn();
  } catch (error) {
    assertEquals(
      error instanceof Error ? error.message : String(error),
      expectedMessage,
    );
    return;
  }
  throw new Error(`Expected ${expectedMessage} to throw`);
}
