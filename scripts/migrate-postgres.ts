import { loadDotEnvIfPresent } from "../lib/cli-env.ts";
import { withPostgresSchemaMigrationLock } from "../lib/postgres-migration.ts";
import {
  createPostgresExecuteClient,
  NO_TIME_LIMITS,
} from "../lib/postgres.ts";

const DEFAULT_SCHEMA_PATH = "sql/neon/001_initial.sql";

function usage(exitCode = 2): never {
  const write = exitCode === 0 ? console.log : console.error;
  write(
    [
      "Usage: deno task db:migrate:postgres [schema.sql]",
      "",
      "Environment:",
      "  POSTGRES_DATABASE_URL, DATABASE_URL, or POSTGRES_URL",
    ].join("\n"),
  );
  Deno.exit(exitCode);
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let mode:
    | "normal"
    | "single"
    | "double"
    | "line_comment"
    | "block_comment"
    | "dollar" = "normal";
  let dollarTag = "";

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];
    current += ch;

    if (mode === "line_comment") {
      if (ch === "\n") mode = "normal";
      continue;
    }

    if (mode === "block_comment") {
      if (ch === "*" && next === "/") {
        current += next;
        i++;
        mode = "normal";
      }
      continue;
    }

    if (mode === "single") {
      if (ch === "'" && next === "'") {
        current += next;
        i++;
      } else if (ch === "'") {
        mode = "normal";
      }
      continue;
    }

    if (mode === "double") {
      if (ch === '"' && next === '"') {
        current += next;
        i++;
      } else if (ch === '"') {
        mode = "normal";
      }
      continue;
    }

    if (mode === "dollar") {
      if (dollarTag && sql.startsWith(dollarTag, i)) {
        current += dollarTag.slice(1);
        i += dollarTag.length - 1;
        mode = "normal";
        dollarTag = "";
      }
      continue;
    }

    if (ch === "-" && next === "-") {
      current += next;
      i++;
      mode = "line_comment";
      continue;
    }

    if (ch === "/" && next === "*") {
      current += next;
      i++;
      mode = "block_comment";
      continue;
    }

    if (ch === "'") {
      mode = "single";
      continue;
    }

    if (ch === '"') {
      mode = "double";
      continue;
    }

    if (ch === "$") {
      const match = sql.slice(i).match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/);
      if (match) {
        dollarTag = match[0];
        current += dollarTag.slice(1);
        i += dollarTag.length - 1;
        mode = "dollar";
        continue;
      }
    }

    if (ch === ";" && mode === "normal") {
      const statement = current.slice(0, -1).trim();
      if (statement) statements.push(statement);
      current = "";
    }
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

export async function migratePostgresSchema(
  schemaPath = DEFAULT_SCHEMA_PATH,
): Promise<{ statements: number; elapsedMs: number }> {
  await loadDotEnvIfPresent();

  const started = performance.now();
  const db = createPostgresExecuteClient(undefined, NO_TIME_LIMITS);
  try {
    let schema = await Deno.readTextFile(schemaPath);
    if (/^CREATE EXTENSION IF NOT EXISTS pg_trgm;$/m.test(schema)) {
      const extension = await db.execute({
        sql:
          "SELECT 1 AS installed FROM pg_extension WHERE extname = 'pg_trgm'",
        args: [],
      });
      if (extension.rows.length !== 1) {
        throw new Error(
          "pg_trgm must be installed by the database operator before deploying",
        );
      }
      schema = schema.replace(
        /^CREATE EXTENSION IF NOT EXISTS pg_trgm;$/m,
        "-- pg_trgm installation verified before migration.",
      );
    }
    const migrationSql = withPostgresSchemaMigrationLock(schema);
    const statements = splitSqlStatements(schema)
      .filter((stmt) => !/^(BEGIN|COMMIT|ROLLBACK)$/i.test(stmt.trim()));
    await db.execute(migrationSql);

    const elapsedMs = Math.round(performance.now() - started);
    console.log(
      `[db:migrate:postgres] applied ${statements.length} statements from ${schemaPath} (${elapsedMs}ms)`,
    );
    return { statements: statements.length, elapsedMs };
  } finally {
    await (db as typeof db & { end?: () => Promise<void> }).end?.();
  }
}

if (import.meta.main) {
  const args = Deno.args.filter((arg) => arg !== "--");
  if (args.includes("--help") || args.includes("-h")) usage(0);
  if (args.length > 1) usage();
  await migratePostgresSchema(args[0] ?? DEFAULT_SCHEMA_PATH);
}
