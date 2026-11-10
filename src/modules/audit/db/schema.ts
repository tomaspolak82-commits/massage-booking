import { sql } from "drizzle-orm";
import { bigint, check, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Owned by the audit module. The application role may only insert and read (spec L-1, Z-*; grants in scripts/db).
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    action: text("action").notNull(),
    actor: text("actor").notNull(),
    entityId: text("entity_id").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
  },
  (table) => [
    check("audit_log_actor_known", sql`${table.actor} in ('client', 'owner')`),
    // Entries of bookings never hold the client's personal data (spec L-1, M-11/AK2, plan phase 6, question 82).
    check(
      "audit_log_booking_without_personal_data",
      sql`${table.action} not like 'booking.%' or not (coalesce(${table.before}, '{}'::jsonb) ?| array['customerName', 'customerPhone', 'customerAddress', 'note'] or coalesce(${table.after}, '{}'::jsonb) ?| array['customerName', 'customerPhone', 'customerAddress', 'note'])`,
    ),
  ],
);
