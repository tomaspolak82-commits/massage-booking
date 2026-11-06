import "server-only";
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
    database = drizzle({ client: new Pool({ connectionString, max: 5 }) });
  }
  return database;
}
