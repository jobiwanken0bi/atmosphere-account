import { loadDotEnvIfPresent } from "../lib/cli-env.ts";
import { withDb } from "../lib/db.ts";
import { runDatabaseMaintenance } from "../lib/db-maintenance.ts";
import { closePostgresExecuteClient } from "../lib/postgres.ts";

await loadDotEnvIfPresent();
try {
  await runDatabaseMaintenance();
} finally {
  // Open connections would keep this running forever.
  await withDb(closePostgresExecuteClient).catch(() => {});
}
// Do not emit OAuth/session maintenance details to shared job logs. The
// command's successful exit is the operational signal automation needs.
console.log("Database maintenance complete.");
