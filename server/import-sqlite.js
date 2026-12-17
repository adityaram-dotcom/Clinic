import { requireSchema } from "./migrations.js";
import { importSqlite } from "./sqlite-import.js";
import { openStore } from "./store.js";

const [source] = process.argv.slice(2);
if (!source) {
  console.error(
    "Usage: npm run db:import -- /path/to/stopped-sqlite-database.sqlite",
  );
  process.exit(1);
}
const db = openStore();
try {
  await requireSchema(db);
  const result = await importSqlite(db, source);
  console.log(
    result
      ? `SQLite import complete: ${JSON.stringify(result)}. Sign in again to start a new session.`
      : "SQLite import already completed; no changes made.",
  );
} catch (error) {
  console.error("SQLite import failed:", error.code ?? error.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
