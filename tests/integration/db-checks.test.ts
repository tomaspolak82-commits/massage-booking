import pg from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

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
