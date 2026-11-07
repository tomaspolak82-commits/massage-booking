import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Owned by the bookings module. The foreign key to services is added in a custom migration,
// so this schema does not import another module's table (rule A-3).
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    serviceId: uuid("service_id").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    status: text("status").notNull().default("pending"),
    // One booking per form submission: a double click or a resent form saves nothing new (spec F-6/AK3).
    formToken: uuid("form_token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("bookings_status_known", sql`${table.status} in ('pending', 'confirmed', 'cancelled')`),
    check("bookings_ends_after_start", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);
