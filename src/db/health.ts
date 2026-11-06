import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "./client";

export type DatabaseHealth = { ok: true } | { ok: false; error: "DATABASE_UNAVAILABLE" };

// Used only by src/app/api/health/route.ts (architecture rule A-16).
export async function checkDatabase(): Promise<DatabaseHealth> {
  try {
    await getDb().execute(sql`select 1`);
    return { ok: true };
  } catch (error) {
    // Technical log (spec.md, chapter 9): error class and message only, never the connection string.
    console.error("[health] database check failed:", error instanceof Error ? `${error.name}: ${error.message}` : "unknown error");
    return { ok: false, error: "DATABASE_UNAVAILABLE" };
  }
}
