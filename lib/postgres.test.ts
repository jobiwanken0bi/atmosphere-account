import { EventEmitter } from "node:events";
import {
  attachPostgresPoolErrorHandler,
  closePostgresExecuteClient,
  createPostgresExecuteClient,
  postgresPoolOptions,
  runPostgresTransactionForTest,
} from "./postgres.ts";

Deno.test("Postgres transactions roll back failed multi-statement writes on one connection", async () => {
  const statements: string[] = [];
  let released = false;
  const failure = new Error("second statement failed");
  const pool = {
    connect: () =>
      Promise.resolve({
        query(statement: string) {
          statements.push(statement);
          return Promise.resolve({ rows: [], rowCount: 1 });
        },
        on() {},
        off() {},
        release() {
          released = true;
        },
      }),
  };

  let caught: unknown = null;
  try {
    await runPostgresTransactionForTest(pool, async (transaction) => {
      await transaction.execute("UPDATE account_host_claim SET updated_at = 1");
      throw failure;
    });
  } catch (error) {
    caught = error;
  }

  if (caught !== failure) {
    throw new Error("expected the original write failure");
  }
  if (
    statements.join("|") !==
      "BEGIN|UPDATE account_host_claim SET updated_at = 1|ROLLBACK"
  ) {
    throw new Error(`unexpected transaction sequence: ${statements.join("|")}`);
  }
  if (!released) {
    throw new Error("expected the transaction connection to release");
  }
});

Deno.test("Postgres transactions destroy a connection when rollback fails", async () => {
  const writeFailure = new Error("write failed");
  const rollbackFailure = new Error("connection lost during rollback");
  let releasedWith: Error | undefined;
  const pool = {
    connect: () =>
      Promise.resolve({
        query(statement: string) {
          if (statement === "ROLLBACK") return Promise.reject(rollbackFailure);
          return Promise.resolve({ rows: [], rowCount: 1 });
        },
        on() {},
        off() {},
        release(error?: Error) {
          releasedWith = error;
        },
      }),
  };

  try {
    await runPostgresTransactionForTest(
      pool,
      () => Promise.reject(writeFailure),
    );
  } catch (error) {
    if (error !== writeFailure) throw error;
  }

  if (releasedWith !== rollbackFailure) {
    throw new Error("expected the broken connection to be destroyed");
  }
});

Deno.test("a connection lost between two statements doesn't stop the server", async () => {
  const connection = Object.assign(new EventEmitter(), {
    query: () => Promise.resolve({ rows: [], rowCount: 1 }),
    release() {},
  });
  await runPostgresTransactionForTest(
    { connect: () => Promise.resolve(connection) },
    () => {
      // Without a listener, this throws.
      connection.emit("error", new Error("Connection terminated"));
      return Promise.resolve();
    },
  );
  if (connection.listenerCount("error") !== 0) {
    throw new Error("expected the listener to go with the transaction");
  }
});

Deno.test("Postgres pool handles failed idle clients without a process-level error", () => {
  let event: string | null = null;
  let listener: ((error: Error) => void) | null = null;
  attachPostgresPoolErrorHandler({
    on(name, callback) {
      event = name;
      listener = callback;
    },
  });

  if (event !== "error" || listener == null) {
    throw new Error("expected an idle-client error listener");
  }
});

Deno.test("Postgres pool keeps idle connections to prevent Deno socket churn", () => {
  const options = postgresPoolOptions(
    "postgres://postgres@127.0.0.1:5432/atmosphere",
    "3",
  );

  if (options.idleTimeoutMillis !== 0) {
    throw new Error(
      `expected idle eviction to be disabled, got ${options.idleTimeoutMillis}`,
    );
  }
  if (options.max !== 3) {
    throw new Error(`expected configured pool max 3, got ${options.max}`);
  }
  if (options.ssl !== false) {
    throw new Error("expected loopback Postgres connections to omit TLS");
  }
});

Deno.test("Postgres pool rejects invalid maximum sizes", () => {
  for (const value of ["0", "-1", "1.5", "not-a-number"]) {
    const options = postgresPoolOptions(
      "postgres://postgres@127.0.0.1:5432/atmosphere",
      value,
    );
    if (options.max !== 20) {
      throw new Error(`expected safe default for ${value}, got ${options.max}`);
    }
  }
});

Deno.test("external Postgres connections verify TLS certificates", () => {
  for (
    const connectionString of [
      "postgres://user:secret@db.example.com/app",
      "postgres://user:secret@db.example.com/app?sslmode=require",
      "postgres://user:secret@db.example.com/app?sslmode=verify-full",
    ]
  ) {
    const options = postgresPoolOptions(connectionString, "3", "");
    if (
      !options.ssl || options.ssl.rejectUnauthorized !== true
    ) {
      throw new Error(`expected verified TLS for ${connectionString}`);
    }
  }
});

Deno.test("Postgres TLS verification requires an explicit opt-out", () => {
  const insecure = postgresPoolOptions(
    "postgres://user:secret@db.example.com/app",
    "3",
    "no-verify",
  );
  if (!insecure.ssl || insecure.ssl.rejectUnauthorized !== false) {
    throw new Error("expected explicit no-verify mode to retain TLS");
  }

  const privateNetwork = postgresPoolOptions(
    "postgres://user:secret@postgres.railway.internal/app",
    "3",
    "",
  );
  if (privateNetwork.ssl !== false) {
    throw new Error("expected Railway private networking to omit TLS");
  }
});

Deno.test("a database that goes quiet gives an error, then works again by itself", async () => {
  // Just enough of Postgres to log in. The first connection then stops
  // answering, as after a network drop. Later ones answer normally.
  const listener = Deno.listen({ hostname: "127.0.0.1", port: 0 });
  const message = (type: string, body: number[]) => [
    type.charCodeAt(0),
    0,
    0,
    0,
    body.length + 4,
    ...body,
  ];
  const ready = message("Z", [73]);
  let connections = 0;
  const sockets: Deno.Conn[] = [];
  const serving = (async () => {
    for await (const socket of listener) {
      sockets.push(socket);
      const quiet = ++connections === 1;
      (async () => {
        const buffer = new Uint8Array(4096);
        await socket.read(buffer);
        await socket.write(
          new Uint8Array([...message("R", [0, 0, 0, 0]), ...ready]),
        );
        while (await socket.read(buffer) !== null) {
          if (quiet) continue;
          const done = [...new TextEncoder().encode("SELECT 0"), 0];
          await socket.write(
            new Uint8Array([
              ...message("1", []),
              ...message("2", []),
              ...message("n", []),
              ...message("C", done),
              ...ready,
            ]),
          );
        }
      })().catch(() => {});
    }
  })().catch(() => {});
  const { port } = listener.addr as Deno.NetAddr;
  const client = createPostgresExecuteClient(
    `postgres://load@127.0.0.1:${port}/quiet`,
    { connectionTimeoutMillis: 500, query_timeout: 200 },
  );
  try {
    let failed = false;
    await client.execute("SELECT 1").catch(() => failed = true);
    if (!failed) throw new Error("expected the quiet connection to give up");
    await client.execute("SELECT 1");
    if (connections !== 2) throw new Error("expected one new connection");
  } finally {
    await closePostgresExecuteClient(client);
    for (const socket of sockets) {
      try {
        socket.close();
      } catch { /* already closed */ }
    }
    listener.close();
    await serving;
  }
});
