import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { AppError } from "./errors";

export interface Database {
  query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: T[] }>;
  transaction<T>(work: (db: Database) => Promise<T>): Promise<T>;
}

const globalDB = globalThis as typeof globalThis & { libraryPool?: Pool };

function resolveDatabaseConfig(): {
  connectionString: string;
  ssl?: { ca: string; rejectUnauthorized: boolean };
} {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new AppError("setup", "Database connection is not configured.", 503);
  }

  const rawCa = process.env.DATABASE_SSL_CA?.trim();
  if (!rawCa) {
    return { connectionString: rawUrl };
  }

  const ca = rawCa.includes("-----BEGIN")
    ? rawCa.replace(/\\n/g, "\n")
    : Buffer.from(rawCa, "base64").toString("utf8");

  const parsed = new URL(rawUrl);
  parsed.searchParams.delete("sslrootcert");
  parsed.searchParams.delete("sslmode");

  return {
    connectionString: parsed.toString(),
    ssl: { ca, rejectUnauthorized: true },
  };
}

export function getPool() {
  const config = resolveDatabaseConfig();
  return (globalDB.libraryPool ??= new Pool({
    connectionString: config.connectionString,
    ...(config.ssl ? { ssl: config.ssl } : {}),
    max: 5,
    connectionTimeoutMillis: 8_000,
    idleTimeoutMillis: 30_000,
    options: "-c search_path=playlist_app,public -c timezone=UTC",
  }));
}

function clientDB(client: PoolClient): Database {
  return {
    query: (sql, params) => client.query(sql, params),
    transaction: async (work) => work(clientDB(client)),
  };
}

export function database(): Database {
  const pool = getPool();
  return {
    query: (sql, params) => pool.query(sql, params),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work(clientDB(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
