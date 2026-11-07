import { sql } from "drizzle-orm";
import { check, integer, pgTable, smallint, time, timestamp, uuid } from "drizzle-orm/pg-core";

// Owned by the settings module (docs/architecture.md: schedule, blocks, parameters).
// Edited in the app from phase 4 (schedule, rules) and phase 6 (blocks); until then the values come from migrations.

// Working hours for each day of the week (ISO: 1 = Monday … 7 = Sunday), Prague wall-clock time.
// Both times empty = closed that day.
export const weeklySchedule = pgTable(
  "weekly_schedule",
  {
    weekday: smallint("weekday").primaryKey(),
    opensAt: time("opens_at"),
    closesAt: time("closes_at"),
  },
  (table) => [
    check("weekly_schedule_weekday_iso", sql`${table.weekday} between 1 and 7`),
    check(
      "weekly_schedule_open_or_closed",
      sql`(${table.opensAt} is null and ${table.closesAt} is null) or (${table.opensAt} < ${table.closesAt})`,
    ),
  ],
);

// Parameters of the booking rules (spec R-02, R-03, R-05); a single row.
export const bookingRules = pgTable(
  "booking_rules",
  {
    id: smallint("id").primaryKey().default(1),
    travelPauseMinutes: integer("travel_pause_minutes").notNull(),
    homePauseMinutes: integer("home_pause_minutes").notNull(),
    slotIntervalMinutes: integer("slot_interval_minutes").notNull(),
    cutoffHour: smallint("cutoff_hour").notNull(),
    maxDaysAhead: integer("max_days_ahead").notNull(),
  },
  (table) => [
    check("booking_rules_single_row", sql`${table.id} = 1`),
    check("booking_rules_pauses_not_negative", sql`${table.travelPauseMinutes} >= 0 and ${table.homePauseMinutes} >= 0`),
    check("booking_rules_interval_positive", sql`${table.slotIntervalMinutes} > 0`),
    check("booking_rules_cutoff_hour", sql`${table.cutoffHour} between 0 and 23`),
    check("booking_rules_max_days_positive", sql`${table.maxDaysAhead} > 0`),
  ],
);

// Times when the owner does not work (spec: Blokace). They occupy time (R-01) but need no pause (R-02/AK7).
export const blocks = pgTable(
  "blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  },
  (table) => [check("blocks_ends_after_start", sql`${table.endsAt} > ${table.startsAt}`)],
);
