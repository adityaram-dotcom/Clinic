import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { first, transaction } from "./store.js";

const columns = {
  workspaces: "id name",
  users: "id workspace_id name email password role active",
  invites: "id workspace_id email token_hash expires",
  clinics: "id workspace_id name address notes archived",
  entries:
    "id workspace_id clinic_id patient phone amount method occurred_at notes created_by updated_by created_at updated_at",
};
const tables = Object.keys(columns);

async function copyRows(client, sqlite, table) {
  const fields = columns[table].split(" ");
  const names = fields.join(", ");
  let pending = [];
  let count = 0;
  async function flush() {
    const params = [];
    const values = pending.map(
      (row) =>
        `(${fields.map((field) => `$${params.push(row[field])}`).join(", ")})`,
    );
    const result = await client.query(
      `INSERT INTO ${table} (${names}) VALUES ${values.join(", ")}`,
      params,
    );
    if (result.rowCount !== pending.length)
      throw new Error(`Import row count did not match for ${table}.`);
    count += result.rowCount;
    pending = [];
  }
  for (const row of sqlite.prepare(`SELECT ${names} FROM ${table}`).iterate()) {
    pending.push(row);
    if (pending.length === 100) await flush();
  }
  if (pending.length) await flush();
  const expected = sqlite
    .prepare(`SELECT count(*) AS count FROM ${table}`)
    .get().count;
  if (count !== expected)
    throw new Error(`Import row count did not match for ${table}.`);
  return count;
}

export async function importSqlite(db, source) {
  return transaction(db, async (client) => {
    await client.query(
      `LOCK TABLE ${[...tables, "sessions", "sqlite_imports"].join(", ")} IN SHARE ROW EXCLUSIVE MODE`,
    );
    if (
      await first(
        client,
        "SELECT version FROM sqlite_imports WHERE version = 1",
      )
    )
      return null;
    for (const table of [...tables, "sessions"]) {
      if (
        (
          await first(
            client,
            `SELECT EXISTS(SELECT 1 FROM ${table}) AS populated`,
          )
        ).populated
      ) {
        throw new Error(
          "The PostgreSQL destination is not empty; no SQLite data was imported.",
        );
      }
    }
    const folder = mkdtempSync(join(tmpdir(), "clinic-ledger-import-"));
    let sqlite;
    try {
      if (!statSync(source).isFile())
        throw new Error("Select a local SQLite database file.");
      const snapshot = join(folder, "source.sqlite");
      // Work on a private copy so SQLite recovery never touches the source or its sidecars.
      for (const suffix of ["", "-wal", "-journal"]) {
        if (!suffix || existsSync(source + suffix))
          copyFileSync(source + suffix, snapshot + suffix);
      }
      sqlite = new DatabaseSync(snapshot);
      if (sqlite.prepare("PRAGMA user_version").get().user_version !== 1) {
        throw new Error("Expected a Clinic Ledger SQLite v1 database.");
      }
      const counts = {};
      for (const table of tables)
        counts[table] = await copyRows(client, sqlite, table);
      await client.query("INSERT INTO sqlite_imports(version) VALUES (1)");
      return counts;
    } finally {
      sqlite?.close();
      rmSync(folder, { recursive: true });
    }
  });
}
