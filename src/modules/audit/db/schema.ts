import { sql } from "drizzle-orm";
import { bigint, check, index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { AUDIT_ACTIONS } from "../contracts";

// The closed list of actions as SQL text; the names are fixed codes from contracts.ts, never input.
const knownActions = sql.raw(AUDIT_ACTIONS.map((action) => `'${action}'`).join(", "));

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
    // Plan phase 6, T7: only the actions of contracts.ts, each with its Czech text (M-9/AK1).
    check("audit_log_action_known", sql`${table.action} in (${knownActions})`),
    // Entries of bookings never hold the client's personal data (spec L-1, M-11/AK2, plan phase 6, question 82).
    check(
      "audit_log_booking_without_personal_data",
      sql`${table.action} not like 'booking.%' or not (coalesce(${table.before}, '{}'::jsonb) ?| array['customerName', 'customerPhone', 'customerAddress', 'note'] or coalesce(${table.after}, '{}'::jsonb) ?| array['customerName', 'customerPhone', 'customerAddress', 'note'])`,
    ),
    // The list goes by date, by action and date, and by booking (spec L-3/AK1, plan phase 6, T8).
    index("audit_log_occurred_at_idx").on(table.occurredAt),
    index("audit_log_action_occurred_at_idx").on(table.action, table.occurredAt),
    index("audit_log_entity_id_idx").on(table.entityId),
  ],
);
