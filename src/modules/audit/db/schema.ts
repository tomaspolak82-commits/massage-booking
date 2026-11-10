import { sql } from "drizzle-orm";
import { bigint, check, index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { AUDIT_ACTIONS } from "../contracts";

// The closed list of actions as SQL text; the names are fixed codes from contracts.ts, never input.
const knownActions = sql.raw(AUDIT_ACTIONS.map((action) => `'${action}'`).join(", "));

// The only keys an entry of a booking may hold, all with text values (Codex review of phase 6): a forbidden key name
// is not enough, a personal value under any other key or nested deeper must not get in either (spec M-11/AK2).
const BOOKING_KEYS = [
  "status",
  "serviceId",
  "startsAt",
  "location",
  "source",
  "cancelledBy",
  "serviceName",
  "serviceDurationMinutes",
  "servicePriceCzk",
  "changedPersonal",
];
const bookingKeys = sql.raw(`array[${BOOKING_KEYS.map((key) => `'${key}'`).join(", ")}]`);
const personalNames = "(customerName|customerPhone|customerAddress|note)";
const onlyKnown = (column: unknown) =>
  sql`(coalesce(jsonb_typeof(${column}), 'object') = 'object' and (coalesce(${column}, '{}'::jsonb) - ${bookingKeys}) = '{}'::jsonb and not jsonb_path_exists(coalesce(${column}, '{}'::jsonb), '$.* ? (@.type() != "string")'))`;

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
    // Only known keys with text values; the changed personal fields only by their names, and only after a change.
    check(
      "audit_log_booking_values_known",
      sql`${table.action} not like 'booking.%' or (${onlyKnown(table.before)} and ${onlyKnown(table.after)} and ${table.before} -> 'changedPersonal' is null and coalesce(${table.after} ->> 'changedPersonal' ~ ${sql.raw(`'^${personalNames}(,${personalNames})*$'`)}, true))`,
    ),
    // The list goes by date, by action and date, and by booking (spec L-3/AK1, plan phase 6, T8).
    index("audit_log_occurred_at_idx").on(table.occurredAt),
    index("audit_log_action_occurred_at_idx").on(table.action, table.occurredAt),
    index("audit_log_entity_id_idx").on(table.entityId),
  ],
);
