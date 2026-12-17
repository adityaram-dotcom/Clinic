import { createApp } from "./app.js";
import { requireSchema } from "./migrations.js";
import { openStore } from "./store.js";

process.umask(0o077);
const port = Number(process.env.PORT ?? 3000);
const db = openStore();
try {
  await requireSchema(db);
} catch (error) {
  await db.end();
  console.error(
    error.code ? `PostgreSQL startup failed: ${error.code}` : error.message,
  );
  process.exit(1);
}
createApp(db, { trustProxy: process.env.TRUST_PROXY === "1" }).listen(
  port,
  "0.0.0.0",
  () => {
    console.log(`Clinic Ledger is listening on port ${port}`);
  },
);
