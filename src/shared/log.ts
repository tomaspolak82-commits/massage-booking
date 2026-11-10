import { randomUUID } from "node:crypto";

// Technical log (spec L-2): errors for the administrator, never personal data.
// Allow-list: only a fixed event code, a fixed operation name, the database error code (SQLSTATE)
// and a random id go out. Error messages and objects are never accepted, because a database
// message can contain the query parameters (name, phone) or the connection address.
export type LogEvent =
  | "DB_IDLE_CONNECTION_FAILED"
  | "DB_HEALTH_CHECK_FAILED"
  | "OPERATION_FAILED";

export type LogOperation = "health" | "pool" | "bookings.create" | "bookings.confirm" | "bookings.manage" | "auth.login" | "services.manage" | "settings.save" | "clients.manage";

export function logError(event: LogEvent, operation: LogOperation, error?: unknown): string {
  const id = randomUUID();
  console.error(JSON.stringify({ level: "error", event, operation, dbCode: databaseErrorCode(error), id }));
  return id;
}

// SQLSTATE codes are five characters (e.g. 23505); anything else is dropped.
function databaseErrorCode(error: unknown): string {
  for (let current = error, depth = 0; current && typeof current === "object" && depth < 5; depth += 1) {
    const code = "code" in current ? current.code : undefined;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = "cause" in current ? current.cause : undefined;
  }
  return "none";
}
