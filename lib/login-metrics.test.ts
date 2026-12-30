import { assertEquals } from "jsr:@std/assert@1";
import { countLogin, failureCode, flushLoginMetrics } from "./login-metrics.ts";

/** What a flush writes to the log. */
function lines(): unknown[] {
  const written: string[] = [];
  const info = console.info;
  console.info = (line: string) => written.push(line);
  try {
    flushLoginMetrics();
  } finally {
    console.info = info;
  }
  return written.map((line) => JSON.parse(line.replace(/^\[login\] /, "")));
}

Deno.test("logins are counted into one line, and a quiet minute has none", () => {
  assertEquals(lines(), []);
  countLogin("open", "ok");
  countLogin("open", "ok");
  countLogin("check", "issuer mismatch", "https://a.example/client.json");
  assertEquals(lines(), [{
    "open.ok": 2,
    "check.issuer mismatch": 1,
    failing_apps: { "https://a.example/client.json": 1 },
  }]);
  assertEquals(lines(), []);
});

Deno.test("only the apps failing most are named", () => {
  for (let app = 1; app <= 9; app++) {
    for (let i = 0; i < app; i++) {
      countLogin("open", "app_blocked", `https://${app}.example/`);
    }
  }
  assertEquals(lines(), [{
    "open.app_blocked": 45,
    failing_apps: {
      "https://9.example/": 9,
      "https://8.example/": 8,
      "https://7.example/": 7,
      "https://6.example/": 6,
      "https://5.example/": 5,
    },
  }]);
});

Deno.test("hosts making up error codes can't fill the memory or the log", () => {
  for (let i = 0; i < 5_000; i++) countLogin("start", `host_par_${i}`);
  const [counts] = lines() as Record<string, number>[];
  assertEquals(Object.keys(counts).length, 201);
  assertEquals(counts["start.other"], 4_800);
});

Deno.test("a failure is named by its code, never by its message", () => {
  assertEquals(
    failureCode(Object.assign(new Error("for alice.example"), {
      code: "57014",
    })),
    "57014",
  );
  assertEquals(
    failureCode(Object.assign(new Error(), { code: "ECONNREFUSED" })),
    "ECONNREFUSED",
  );
  assertEquals(
    failureCode(Object.assign(new Error(), { code: "alice.example" })),
    "unknown",
  );
  assertEquals(failureCode(new Error("Connection timed out")), "timeout");
  assertEquals(failureCode("alice.example"), "unknown");
});

Deno.test("the line is written each minute without being asked", () => {
  const { setTimeout, console: { info } } = globalThis;
  const written: string[] = [];
  let minute = () => {};
  globalThis.setTimeout = ((run: () => void, ms: number) => {
    assertEquals(ms, 60_000);
    minute = run;
    return setTimeout(() => {}, 0);
  }) as typeof globalThis.setTimeout;
  console.info = (line: string) => written.push(line);
  try {
    countLogin("open", "ok");
    minute();
  } finally {
    globalThis.setTimeout = setTimeout;
    console.info = info;
  }
  assertEquals(written, ['[login] {"open.ok":1}']);
});
