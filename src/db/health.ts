import "server-only";
import { sql } from "drizzle-orm";
import { logError } from "@/shared/log";
import { getDb } from "./client";

export type DatabaseHealth = { ok: true } | { ok: false; error: "DATABASE_UNAVAILABLE" };

// Used only by src/app/api/health/route.ts (architecture rule A-16).
export async function checkDatabase(): Promise<DatabaseHealth> {
  try {
    await getDb().execute(sql`select 1`);
    return { ok: true };
  } catch (error) {
    // Technical log (spec L-2): database error code only, never the message (it can contain the SQL
    // with its parameters or the database user name).
    logError("DB_HEALTH_CHECK_FAILED", "health", error);
    return { ok: false, error: "DATABASE_UNAVAILABLE" };
  }
}
