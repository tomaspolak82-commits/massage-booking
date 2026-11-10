import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Owned by the bookings module. The foreign key to services is added in a custom migration,
// so this schema does not import another module's table (rule A-3). The overlap guard (R-01/AK6) is also in a
// custom migration (0005): Drizzle cannot express an exclusion constraint (docs/decisions.md).
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    serviceId: uuid("service_id").notNull(),
    // The service as it was when the booking was made; later edits of the service do not change it (spec R-13).
    serviceName: text("service_name").notNull(),
    serviceDurationMinutes: integer("service_duration_minutes").notNull(),
    servicePriceCzk: integer("service_price_czk").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    customerName: text("customer_name").notNull(),
    // Always stored as "777 123 456", so the limit per phone counts every way of writing one number (R-06/AK2).
    customerPhone: text("customer_phone").notNull(),
    // Only for a massage at the client's place, required there (R-09); never stored for the studio (F-4/AK1).
    customerAddress: text("customer_address"),
    // Optional note of the client (F-4), e.g. "two people"; null when empty.
    note: text("note"),
    status: text("status").notNull().default("pending"),
    // Where the massage takes place (spec: Místo, F-2): studio = at our place, client_home = at the client's.
    // It decides the pause between massages (R-02).
    location: text("location").notNull().default("studio"),
    // One booking per form submission: a double click or a resent form saves nothing new (spec F-6/AK3).
    formToken: uuid("form_token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // Who cancelled (spec Pojmy, M-3/AK5): client = on the client's wish, owner = the owner herself; set exactly
    // when the booking is cancelled. The client never cancels through the web (R-10); the owner records the reason.
    cancelledBy: text("cancelled_by"),
    // Where the booking came from (spec Pojmy, R-06/AK5): web = the client's form, owner = written by the owner.
    // Set when the booking is made, never changed. The default is the original path (the code always names it).
    source: text("source").notNull().default("web"),
    // Raised by every change; a form sent with an older version changes nothing (M-3/AK8, plan phase 6, T11).
    version: integer("version").notNull().default(1),
    // The client of the card file the owner chose when confirming or writing the booking (spec M-6/AK1, AK6);
    // empty until then. The foreign key to clients is in a custom migration (rule A-3).
    clientId: uuid("client_id"),
  },
  (table) => [
    check("bookings_status_known", sql`${table.status} in ('pending', 'confirmed', 'cancelled')`),
    check("bookings_location_known", sql`${table.location} in ('studio', 'client_home')`),
    // Lengths count characters in both layers (Zod and char_length), no spaces at the edges (R-09/AK1).
    check("bookings_name_text", sql`char_length(${table.customerName}) between 1 and 100 and ${table.customerName} !~ '^[[:space:]]|[[:space:]]$'`),
    check("bookings_phone_format", sql`${table.customerPhone} ~ '^[1-9][0-9]{2} [0-9]{3} [0-9]{3}$'`),
    check(
      "bookings_address_by_location",
      sql`(${table.location} = 'studio' and ${table.customerAddress} is null) or (${table.location} = 'client_home' and ${table.customerAddress} is not null and char_length(${table.customerAddress}) between 5 and 200 and ${table.customerAddress} !~ '^[[:space:]]|[[:space:]]$')`,
    ),
    check("bookings_note_text", sql`${table.note} is null or (char_length(${table.note}) between 1 and 500 and ${table.note} !~ '^[[:space:]]|[[:space:]]$')`),
    check("bookings_ends_after_start", sql`${table.endsAt} > ${table.startsAt}`),
    check("bookings_cancelled_by_known", sql`${table.cancelledBy} in ('client', 'owner')`),
    check("bookings_cancelled_by_with_status", sql`(${table.status} = 'cancelled') = (${table.cancelledBy} is not null)`),
    check("bookings_source_known", sql`${table.source} in ('web', 'owner')`),
    check("bookings_version_positive", sql`${table.version} >= 1`),
    // The history on the client's card and the audit filter by client read the bookings of one client (M-6/AK4, L-3/AK2).
    index("bookings_client_id_idx").on(table.clientId),
  ],
);
