import { migrate } from "./migrations.js";
import { openStore } from "./store.js";

const db = openStore();
try {
  await migrate(db);
  console.log("PostgreSQL schema is up to date.");
} catch (error) {
  console.error("PostgreSQL migration failed:", error.code ?? error.name);
  process.exitCode = 1;
} finally {
  await db.end();
}
