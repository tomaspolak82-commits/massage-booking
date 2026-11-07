import { sql } from "drizzle-orm";
import { check, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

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
    customerPhone: text("customer_phone").notNull(),
    status: text("status").notNull().default("pending"),
    // Where the massage takes place (spec: Místo). It decides the pause between massages (R-02).
    // Clients can choose it from phase 5 (F-2); until then every web booking is at_home.
    location: text("location").notNull().default("at_home"),
    // One booking per form submission: a double click or a resent form saves nothing new (spec F-6/AK3).
    formToken: uuid("form_token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("bookings_status_known", sql`${table.status} in ('pending', 'confirmed', 'cancelled')`),
    check("bookings_location_known", sql`${table.location} in ('at_home', 'at_client')`),
    check("bookings_ends_after_start", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);
