import "server-only";
import { attachDatabasePool } from "@vercel/functions/db-connections";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// Shared database connection (infrastructure only, no table queries) – docs/architecture.md.
// Created lazily on first use, so building the app does not need a database.
let database: NodePgDatabase | undefined;

export function getDb(): NodePgDatabase {
  if (!database) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set (see README, section Proměnné prostředí).");
    }
    database = drizzle({ client: createPool(connectionString) });
  }
  return database;
}

// Pool settings: docs/decisions.md (2026-11-06, database connection).
// max 2 per instance (Neon pooled endpoint caps the total), wait at most 10 s for a connection.
// Idle connections close after 10 s (pg default idleTimeoutMillis).
export function createPool(connectionString: string): Pool {
  const pool = new Pool({ connectionString, max: 2, connectionTimeoutMillis: 10_000 });
  // An idle connection can drop (Neon suspends after 5 min). Without this listener
  // the pool's "error" event would crash the app. Log class and code only, never the message.
  pool.on("error", (error) => {
    const code = "code" in error ? String(error.code) : "none";
    console.error(`[db] idle connection failed: ${error.name}, code ${code}`);
  });
  // On Vercel keeps the function alive until idle connections are closed; no-op elsewhere.
  attachDatabasePool(pool);
  return pool;
}
