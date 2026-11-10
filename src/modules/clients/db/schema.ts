import { sql } from "drizzle-orm";
import { check, date, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Owned by the clients module (spec M-6, plan phase 7, T1). A client is created only when the owner confirms or
// writes a booking (M-6/AK3); bookings point to it through bookings.client_id (custom migration, rule A-3).
// The same checks as the booking (R-08, R-09/AK1): texts trimmed, lengths in characters as Zod counts them.
export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    // Always "777 123 456", as in the booking. Not unique: two people may share one number (spec, Pojmy).
    phone: text("phone").notNull(),
    // Optional on the card: the card has no place of massage that would require it (M-6/AK4).
    address: text("address"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // Raised by every change; a form sent with an older version changes nothing (M-6/AK4).
    version: integer("version").notNull().default(1),
  },
  (table) => [
    check("clients_name_text", sql`char_length(${table.name}) between 1 and 100 and ${table.name} !~ '^[[:space:]]|[[:space:]]$'`),
    check("clients_phone_format", sql`${table.phone} ~ '^[1-9][0-9]{2} [0-9]{3} [0-9]{3}$'`),
    check(
      "clients_address_text",
      sql`${table.address} is null or (char_length(${table.address}) between 5 and 200 and ${table.address} !~ '^[[:space:]]|[[:space:]]$')`,
    ),
    check("clients_version_positive", sql`${table.version} >= 1`),
    index("clients_phone_idx").on(table.phone),
  ],
);

// Private notes of the owner about massages (M-6/AK5): a date and a text, no link to a booking (question 90).
export const clientNotes = pgTable(
  "client_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    noteDate: date("note_date").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    version: integer("version").notNull().default(1),
  },
  (table) => [
    check("client_notes_text", sql`char_length(${table.text}) between 1 and 2000 and ${table.text} !~ '^[[:space:]]|[[:space:]]$'`),
    check("client_notes_version_positive", sql`${table.version} >= 1`),
    index("client_notes_client_id_idx").on(table.clientId),
  ],
);
