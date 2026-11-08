import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { PHASE5_BLOCKERS_SQL } from "../../scripts/db/setup-deployed.mjs";

// The database itself rejects services, schedules and rules outside the allowed ranges, also when a write
// bypasses the application (plan phase 4, T3). Every statement runs in a transaction that is always rolled back,
// so the shared settings rows never change for other test files.
const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

beforeAll(() => client.connect());
afterAll(() => client.end());

// Runs the statement and returns the name of the check that refused it, or "ok".
async function outcome(statement: string, values: unknown[] = []): Promise<string> {
  await client.query("begin");
  try {
    await client.query(statement, values);
    return "ok";
  } catch (error) {
    const { code, constraint } = error as { code?: string; constraint?: string };
    if (code !== "23514") throw error;
    return constraint ?? "unknown check";
  } finally {
    await client.query("rollback");
  }
}

const setDay = (closed: boolean, opensAt: string | null, closesAt: string | null) =>
  outcome("update weekly_schedule set closed = $1, opens_at = $2, closes_at = $3 where weekday = 3", [closed, opensAt, closesAt]);

describe("M-8/AK2 M-8/AK6 the database refuses a schedule day that is not a proper interval or closed without times", () => {
  test.each([
    [true, null, null, "ok"],
    [false, "09:00", "17:00", "ok"],
    [false, "00:00", "24:00", "ok"],
    [false, "09:05", "16:55", "ok"],
    [true, "09:00", "17:00", "ok"],
    [false, null, null, "weekly_schedule_open_or_closed"],
    [false, "09:00", null, "weekly_schedule_open_or_closed"],
    [false, null, "17:00", "weekly_schedule_open_or_closed"],
    [true, "09:00", null, "weekly_schedule_open_or_closed"],
    [false, "17:00", "17:00", "weekly_schedule_open_or_closed"],
    [false, "17:00", "09:00", "weekly_schedule_open_or_closed"],
    [true, "17:00", "09:00", "weekly_schedule_open_or_closed"],
    [false, "09:01", "17:00", "weekly_schedule_five_minute_step"],
    [false, "09:00", "16:58", "weekly_schedule_five_minute_step"],
    [false, "09:00:30", "17:00", "weekly_schedule_five_minute_step"],
    [false, "09:00", "17:00:00.5", "weekly_schedule_five_minute_step"],
    [true, "09:01", "17:00", "weekly_schedule_five_minute_step"],
  ])("closed %s, opens %s, closes %s -> %s", async (closed, opensAt, closesAt, expected) => {
    expect(await setDay(closed, opensAt, closesAt)).toBe(expected);
  });
});

describe("M-8/AK3 the database refuses booking rules outside their ranges", () => {
  test.each([
    ["travel_pause_minutes", 0, "ok"],
    ["travel_pause_minutes", 60, "ok"],
    ["travel_pause_minutes", 61, "booking_rules_pauses_range"],
    ["travel_pause_minutes", -1, "booking_rules_pauses_range"],
    ["home_pause_minutes", 0, "ok"],
    ["home_pause_minutes", 60, "ok"],
    ["home_pause_minutes", 61, "booking_rules_pauses_range"],
    ["home_pause_minutes", -1, "booking_rules_pauses_range"],
    ["slot_interval_minutes", 10, "ok"],
    ["slot_interval_minutes", 15, "ok"],
    ["slot_interval_minutes", 20, "ok"],
    ["slot_interval_minutes", 30, "ok"],
    ["slot_interval_minutes", 60, "ok"],
    ["slot_interval_minutes", 25, "booking_rules_interval_allowed"],
    ["slot_interval_minutes", 5, "booking_rules_interval_allowed"],
    ["cutoff_hour", 0, "ok"],
    ["cutoff_hour", 23, "ok"],
    ["cutoff_hour", 24, "booking_rules_cutoff_hour"],
    ["cutoff_hour", -1, "booking_rules_cutoff_hour"],
    ["max_days_ahead", 1, "ok"],
    ["max_days_ahead", 365, "ok"],
    ["max_days_ahead", 0, "booking_rules_max_days_range"],
    ["max_days_ahead", 366, "booking_rules_max_days_range"],
  ])("M-8/AK3 %s = %i -> %s", async (column, value, expected) => {
    expect(await outcome(`update booking_rules set ${column} = $1 where id = 1`, [value])).toBe(expected);
  });

  test.each([
    [1, "ok"],
    [10, "ok"],
    [0, "booking_rules_phone_limit_range"],
    [11, "booking_rules_phone_limit_range"],
  ])("R-06/AK4 limit per phone %i -> %s", async (value, expected) => {
    expect(await outcome("update booking_rules set max_bookings_per_phone = $1 where id = 1", [value])).toBe(expected);
  });
});

describe("M-8/AK4 the database refuses a contact phone that is not a Czech number", () => {
  test.each([
    ["+420 777 888 999", "ok"],
    ["777888999", "ok"],
    ["+421 777 888 999", "contact_phone_format"],
    ["077 888 999", "contact_phone_format"],
    ["777 888 99", "contact_phone_format"],
    [" 777 888 999", "contact_phone_format"],
  ])("M-8/AK4 phone %j -> %s", async (phone, expected) => {
    expect(await outcome("update contact set phone = $1 where id = 1", [phone])).toBe(expected);
  });

  test("there is exactly one contact row", async () => {
    expect(await outcome("insert into contact (id, phone) values (2, '777888999')")).toBe("contact_single_row");
  });
});

describe("M-7/AK2 the database refuses services outside their ranges", () => {
  const update = (column: string, value: unknown) => outcome(`update services set ${column} = $1 where id = $2`, [value, SERVICE_ID]);

  test.each([
    [15, "ok"],
    [240, "ok"],
    [10, "services_duration_range"],
    [245, "services_duration_range"],
    [17, "services_duration_range"],
  ])("M-7/AK2 duration %i min -> %s", async (value, expected) => {
    expect(await update("duration_minutes", value)).toBe(expected);
  });

  test.each([
    [0, "ok"],
    [20000, "ok"],
    [-1, "services_price_range"],
    [20001, "services_price_range"],
  ])("M-7/AK2 price %i CZK -> %s", async (value, expected) => {
    expect(await update("price_czk", value)).toBe(expected);
  });

  test.each([
    ["name", "Š".repeat(80), "ok"],
    ["name", "Š".repeat(81), "services_name_text"],
    ["name", "", "services_name_text"],
    ["name", " Masáž", "services_name_text"],
    ["name", "Masáž\t", "services_name_text"],
    ["name", "Masáž zad", "ok"],
    ["description", "ž".repeat(500), "ok"],
    ["description", "ž".repeat(501), "services_description_text"],
    ["description", "", "services_description_text"],
    ["description", "Řádek jedna\nřádek dva", "ok"],
    ["description", "Text\n", "services_description_text"],
  ])("M-7/AK2 %s %j -> %s", async (column, value, expected) => {
    expect(await update(column, value)).toBe(expected);
  });
});

describe("R-08 R-09 F-2 the database refuses bookings that break the client form rules, also when a write bypasses the app", () => {
  // One valid booking far in the future (rolled back); each case changes one column.
  const insert = (values: { location?: string; address?: string | null; name?: string; phone?: string; note?: string | null }) =>
    outcome(
      `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at,
         customer_name, customer_phone, location, customer_address, note, form_token)
       values ($1, 'Klasická masáž zad', 60, 700, '2039-01-03 09:00+01', '2039-01-03 10:00+01', $2, $3, $4, $5, $6, gen_random_uuid())`,
      [SERVICE_ID, values.name ?? "Test Kontrola", values.phone ?? "777 123 456", values.location ?? "studio", values.address ?? null, values.note ?? null],
    );

  test.each([
    [{}, "ok"],
    [{ location: "client_home", address: "Dlouhá 12" }, "ok"],
    [{ location: "client_home", address: null }, "bookings_address_by_location"],
    [{ location: "client_home", address: "Dům1" }, "bookings_address_by_location"],
    [{ location: "client_home", address: "ž".repeat(200) }, "ok"],
    [{ location: "client_home", address: "ž".repeat(201) }, "bookings_address_by_location"],
    [{ location: "client_home", address: " Dlouhá 12" }, "bookings_address_by_location"],
    [{ location: "studio", address: "Dlouhá 12" }, "bookings_address_by_location"],
  ])("F-2/AK2 R-09/AK1 %j -> %s", async (values, expected) => {
    expect(await insert(values)).toBe(expected);
  });

  // An unknown place breaks two checks at once (the place and the address rule) and PostgreSQL names only one.
  test.each(["at_home", "at_client", "garden"])("F-2/AK2 unknown place %j is refused by a check", async (location) => {
    expect(["bookings_location_known", "bookings_address_by_location"]).toContain(await insert({ location }));
    expect(["bookings_location_known", "bookings_address_by_location"]).toContain(await insert({ location, address: "Dlouhá 12" }));
  });

  test.each([
    [{ name: "ř".repeat(100) }, "ok"],
    [{ name: "ř".repeat(101) }, "bookings_name_text"],
    [{ name: "" }, "bookings_name_text"],
    [{ name: "Jana " }, "bookings_name_text"],
    [{ note: "é".repeat(500) }, "ok"],
    [{ note: "é".repeat(501) }, "bookings_note_text"],
    [{ note: "" }, "bookings_note_text"],
    [{ note: " dvě osoby" }, "bookings_note_text"],
  ])("R-09/AK1 %j -> %s", async (values, expected) => {
    expect(await insert(values)).toBe(expected);
  });

  test.each([
    ["777 123 456", "ok"],
    ["777123456", "bookings_phone_format"],
    ["+420 777 123 456", "bookings_phone_format"],
    ["077 123 456", "bookings_phone_format"],
  ])("R-08/AK1 R-06/AK2 stored phone %j -> %s (only one spelling is stored)", async (phone, expected) => {
    expect(await insert({ phone })).toBe(expected);
  });
});

describe("migration 0010 takes over old bookings (plan phase 5, T1 and T2)", () => {
  // The data statements of the real migration file run against a temporary table of the same name: in a session the
  // temporary schema comes first, so "bookings" means the copy. Everything is rolled back.
  const migration = readFileSync("migrations/0010_phase5-location-address-phone.sql", "utf8");
  const dataStatements = migration
    .split("--> statement-breakpoint")
    .map((part) => part.replace(/^\s*--.*$/gm, "").trim())
    .filter((statement) => statement.startsWith("UPDATE"));

  async function migrateCopy(rows: [string, string][]) {
    await client.query("begin");
    try {
      await client.query("create temp table bookings (id serial, location text, customer_phone text) on commit drop");
      for (const [location, phone] of rows) await client.query("insert into bookings (location, customer_phone) values ($1, $2)", [location, phone]);
      const before = (await client.query(PHASE5_BLOCKERS_SQL)).rows[0];
      for (const statement of dataStatements) await client.query(statement);
      const after = (await client.query("select location, customer_phone as phone from bookings order by id")).rows;
      return { before, after };
    } finally {
      await client.query("rollback");
    }
  }

  test("the migration has the two data statements", () => {
    expect(dataStatements).toHaveLength(2);
  });

  test("R-06/AK2 old places get the new names and every valid spelling of a phone becomes 777 123 456", async () => {
    const { before, after } = await migrateCopy([
      ["at_home", "777123456"],
      ["at_home", "+420 777 123 456"],
      ["at_home", "+420777123456"],
      ["at_home", "777 123456"],
      ["at_client", "777 123 456"],
    ]);
    expect(before).toEqual({ atClient: 1, badPhone: 0 });
    expect(after).toEqual([
      { location: "studio", phone: "777 123 456" },
      { location: "studio", phone: "777 123 456" },
      { location: "studio", phone: "777 123 456" },
      { location: "studio", phone: "777 123 456" },
      { location: "client_home", phone: "777 123 456" },
    ]);
  });

  test("a phone outside the Czech format is left as it is and counted by setup-deployed before the migration", async () => {
    const { before, after } = await migrateCopy([
      ["at_home", "+421 777 123 456"],
      ["at_home", "12345678901"],
    ]);
    expect(before).toEqual({ atClient: 0, badPhone: 2 });
    expect(after.map((row) => row.phone)).toEqual(["+421 777 123 456", "12345678901"]);
  });
});
