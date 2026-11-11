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
  // The client of the card file a booking belongs to: an ID, not a personal value (plan phase 7, T5).
  "clientId",
];
const keyArray = (keys: string[]) => sql.raw(`array[${keys.map((key) => `'${key}'`).join(", ")}]`);
const personalNames = "(customerName|customerPhone|customerAddress|note)";
const onlyKnown = (column: unknown, keys: string[]) =>
  sql`(coalesce(jsonb_typeof(${column}), 'object') = 'object' and (coalesce(${column}, '{}'::jsonb) - ${keyArray(keys)}) = '{}'::jsonb and not jsonb_path_exists(coalesce(${column}, '{}'::jsonb), '$.* ? (@.type() != "string")'))`;

// Entries of the card file (client.*, note.*) never hold the contacts nor the text of a note (spec L-1, M-6/AK5):
// only the note's ID and date and the names of changed fields (plan phase 7, T5). entity_id is the client's ID.
// A deleted client keeps only how many notes went with it (spec M-6/AK8, plan phase 9, T4), digits only.
const CLIENT_KEYS = ["noteId", "noteDate", "changed", "noteCount"];
const clientFieldNames = "(name|phone|address|text)";

// An ID is a lowercase UUID as PostgreSQL writes it, a date of the massage is YYYY-MM-DD: a text key alone would let
// a note's text or a name in under an allowed key (Codex review of phase 7).
const UUID = "'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'";
const DATE = "'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'";
const COUNT = "'^[0-9]+$'";
const shaped = (column: unknown, key: string, pattern: string) => sql`coalesce(${column} ->> ${sql.raw(`'${key}'`)} ~ ${sql.raw(pattern)}, true)`;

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
      sql`${table.action} not like 'booking.%' or (${onlyKnown(table.before, BOOKING_KEYS)} and ${onlyKnown(table.after, BOOKING_KEYS)} and ${table.before} -> 'changedPersonal' is null and coalesce(${table.after} ->> 'changedPersonal' ~ ${sql.raw(`'^${personalNames}(,${personalNames})*$'`)}, true))`,
    ),
    check(
      "audit_log_client_values_known",
      sql`not (${table.action} like 'client.%' or ${table.action} like 'note.%') or (${onlyKnown(table.before, CLIENT_KEYS)} and ${onlyKnown(table.after, CLIENT_KEYS)} and ${table.before} -> 'changed' is null and coalesce(${table.after} ->> 'changed' ~ ${sql.raw(`'^${clientFieldNames}(,${clientFieldNames})*$'`)}, true))`,
    ),
    check(
      "audit_log_card_values_shaped",
      sql`${shaped(table.before, "clientId", UUID)} and ${shaped(table.after, "clientId", UUID)} and ${shaped(table.before, "noteId", UUID)} and ${shaped(table.after, "noteId", UUID)} and ${shaped(table.before, "noteDate", DATE)} and ${shaped(table.after, "noteDate", DATE)} and ${shaped(table.before, "noteCount", COUNT)} and ${shaped(table.after, "noteCount", COUNT)}`,
    ),
    // The list goes by date, by action and date, and by booking (spec L-3/AK1, plan phase 6, T8).
    index("audit_log_occurred_at_idx").on(table.occurredAt),
    index("audit_log_action_occurred_at_idx").on(table.action, table.occurredAt),
    index("audit_log_entity_id_idx").on(table.entityId),
  ],
);
