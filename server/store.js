import { types, Pool } from "pg";

export function openStore(connectionString = process.env.DATABASE_URL) {
  if (!connectionString)
    throw new Error(
      "Set DATABASE_URL to the Clinic Ledger PostgreSQL database.",
    );
  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 5000,
    types: {
      getTypeParser(oid, format) {
        return oid === types.builtins.INT8 && format !== "binary"
          ? Number
          : types.getTypeParser(oid, format);
      },
    },
  });
  pool.on("error", (error) =>
    console.error("PostgreSQL connection error:", error.code ?? error.name),
  );
  return pool;
}

export async function first(db, sql, values) {
  return (await db.query(sql, values)).rows[0];
}

export async function transaction(db, work) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    try {
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
  }
}
