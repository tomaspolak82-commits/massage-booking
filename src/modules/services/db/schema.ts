import { boolean, check, integer, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Owned by the services module (docs/architecture.md, "Data a transakce").
export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    priceCzk: integer("price_czk").notNull(),
    active: boolean("active").notNull().default(true),
  },
  (table) => [
    check("services_duration_positive", sql`${table.durationMinutes} > 0`),
    check("services_price_not_negative", sql`${table.priceCzk} >= 0`),
  ],
);
