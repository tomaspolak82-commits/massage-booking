import { sql } from "drizzle-orm";
import { boolean, check, integer, pgTable, smallint, text, time, timestamp, uuid } from "drizzle-orm/pg-core";

// Owned by the settings module (docs/architecture.md: schedule, blocks, parameters).
// Edited in the app: schedule, rules and contact from phase 4, blocks from phase 6. Defaults come from migrations.

// Working hours for each day of the week (ISO: 1 = Monday … 7 = Sunday), Prague wall-clock time.
// A closed day keeps its last times, so reopening it brings them back (spec M-8/AK6); it may also have none.
// Times on a 5-minute step without seconds, 0:00–24:00 (spec M-8/AK2).
export const weeklySchedule = pgTable(
  "weekly_schedule",
  {
    weekday: smallint("weekday").primaryKey(),
    closed: boolean("closed").notNull().default(false),
    opensAt: time("opens_at"),
    closesAt: time("closes_at"),
  },
  (table) => [
    check("weekly_schedule_weekday_iso", sql`${table.weekday} between 1 and 7`),
    // Both times filled and in order, or both empty on a closed day. "opens_at < closes_at" alone is not enough:
    // with one time empty the comparison is unknown and a check passes on unknown (deferred from the phase 3 review).
    check(
      "weekly_schedule_open_or_closed",
      sql`(${table.opensAt} is null and ${table.closesAt} is null and ${table.closed}) or (${table.opensAt} is not null and ${table.closesAt} is not null and ${table.opensAt} < ${table.closesAt})`,
    ),
    check(
      "weekly_schedule_five_minute_step",
      sql`extract(epoch from ${table.opensAt}) % 300 = 0 and extract(epoch from ${table.closesAt}) % 300 = 0`,
    ),
  ],
);

// Parameters of the booking rules (spec R-02, R-03, R-05); a single row. Ranges: spec M-8/AK3.
export const bookingRules = pgTable(
  "booking_rules",
  {
    id: smallint("id").primaryKey().default(1),
    travelPauseMinutes: integer("travel_pause_minutes").notNull(),
    homePauseMinutes: integer("home_pause_minutes").notNull(),
    slotIntervalMinutes: integer("slot_interval_minutes").notNull(),
    cutoffHour: smallint("cutoff_hour").notNull(),
    maxDaysAhead: integer("max_days_ahead").notNull(),
    // How many future bookings one phone may have through the web (spec R-06, ch. 8).
    maxBookingsPerPhone: integer("max_bookings_per_phone").notNull().default(2),
  },
  (table) => [
    check("booking_rules_single_row", sql`${table.id} = 1`),
    check("booking_rules_pauses_range", sql`${table.travelPauseMinutes} between 0 and 60 and ${table.homePauseMinutes} between 0 and 60`),
    check("booking_rules_interval_allowed", sql`${table.slotIntervalMinutes} in (10, 15, 20, 30, 60)`),
    check("booking_rules_cutoff_hour", sql`${table.cutoffHour} between 0 and 23`),
    check("booking_rules_max_days_range", sql`${table.maxDaysAhead} between 1 and 365`),
    check("booking_rules_phone_limit_range", sql`${table.maxBookingsPerPhone} between 1 and 10`),
  ],
);

// Phone number clients call to cancel or change a booking (spec ch. 8, F-6/AK2); a single row.
// Czech format: optional +420, then nine digits, spaces allowed between groups (spec M-8/AK4).
export const contact = pgTable(
  "contact",
  {
    id: smallint("id").primaryKey().default(1),
    phone: text("phone").notNull(),
  },
  (table) => [
    check("contact_single_row", sql`${table.id} = 1`),
    check("contact_phone_format", sql`${table.phone} ~ '^([+]420 ?)?[1-9][0-9]{2} ?[0-9]{3} ?[0-9]{3}$'`),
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
