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
    // Technical log (spec.md, chapter 9): error class and database error code only. Messages are not logged:
    // they can contain the SQL with its parameters or the database user name.
    const cause = error instanceof Error ? error.cause : undefined;
    const code = cause && typeof cause === "object" && "code" in cause ? String(cause.code) : "none";
    console.error(`[health] database check failed: ${error instanceof Error ? error.name : "unknown"}, code ${code}`);
    return { ok: false, error: "DATABASE_UNAVAILABLE" };
  }
}
