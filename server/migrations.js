import { readFile } from "node:fs/promises";
import { first, transaction } from "./store.js";

const migrations = ["001-initial.sql"];

export async function migrate(db) {
  return transaction(db, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(723036194)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY)",
    );
    const applied = new Set(
      (await client.query("SELECT version FROM schema_migrations")).rows.map(
        (row) => row.version,
      ),
    );
    for (const version of migrations) {
      if (applied.has(version)) continue;
      await client.query(
        await readFile(
          new URL(`./migrations/${version}`, import.meta.url),
          "utf8",
        ),
      );
      await client.query("INSERT INTO schema_migrations VALUES ($1)", [
        version,
      ]);
    }
  });
}

export async function requireSchema(db) {
  const table = await first(
    db,
    "SELECT to_regclass('schema_migrations') IS NOT NULL AS present",
  );
  if (
    !table.present ||
    !(await first(
      db,
      "SELECT version FROM schema_migrations WHERE version = $1",
      [migrations.at(-1)],
    ))
  ) {
    throw new Error(
      "The PostgreSQL schema is not ready. Run npm run db:migrate first.",
    );
  }
}
