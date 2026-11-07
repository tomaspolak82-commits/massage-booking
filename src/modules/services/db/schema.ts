import { boolean, check, integer, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Owned by the services module (docs/architecture.md, "Data a transakce"). Ranges: spec M-7/AK2.
// Texts are stored trimmed; length counts characters, as Zod does.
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
    check("services_name_text", sql`char_length(${table.name}) between 1 and 80 and ${table.name} !~ '^[[:space:]]|[[:space:]]$'`),
    check(
      "services_description_text",
      sql`char_length(${table.description}) between 1 and 500 and ${table.description} !~ '^[[:space:]]|[[:space:]]$'`,
    ),
    check("services_duration_range", sql`${table.durationMinutes} between 15 and 240 and ${table.durationMinutes} % 5 = 0`),
    check("services_price_range", sql`${table.priceCzk} between 0 and 20000`),
  ],
);
