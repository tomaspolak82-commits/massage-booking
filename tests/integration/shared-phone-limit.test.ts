import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { login } from "@/modules/auth";
import { createBooking, createManualBooking, updateBooking } from "@/modules/bookings";
import { saveRules } from "@/modules/settings";
import { setOwnerPassword } from "../../scripts/owner-set-password.mjs";
import { bookingGuard, randomPhone } from "./support";

// Limit of future web bookings per phone (spec R-06, L-1/AK5). Changes the rules the whole app uses, so it is a
// shared-* file (runs after all other files, one at a time) and puts the defaults back after every test.
// Bookings are named "Test Limit", on 15-17 December 2026, and removed after every test; every test has its own phone.
const PASSWORD = "correct horse battery staple";
const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f"; // seeded by migrations/0001, 60 minutes
const NOW = new Date("2026-11-07T10:00:00Z"); // Saturday, 11:00 in Prague
const DAY = "2026-12-15"; // Tuesday
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
let token: string;

async function rows(query: ReturnType<typeof sql>) {
  return (await getDb().execute(query)).rows as Record<string, unknown>[];
}
beforeAll(async () => {
  await setOwnerPassword(pool, PASSWORD);
  await getDb().execute(sql`delete from login_attempts`);
  const session = await login(PASSWORD, `test-${randomUUID()}`);
  if (!session.ok) throw new Error(session.error);
  token = session.data.token;
});
afterEach(async () => {
  await getDb().execute(sql`update booking_rules set travel_pause_minutes = 30, home_pause_minutes = 0, slot_interval_minutes = 30,
    cutoff_hour = 18, max_days_ahead = 90, max_bookings_per_phone = 2`);
  await getDb().execute(sql`delete from bookings where customer_name = 'Test Limit'`);
});
afterAll(() => pool.end());

const spaced = (digits: string) => `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
const book = async (phone: string, time: string, date = DAY, extra: Record<string, unknown> = {}) =>
  createBooking({ serviceId: SERVICE_ID, location: "studio", date, time, name: "Test Limit", phone, formToken: randomUUID(), ...extra }, () => NOW, await bookingGuard());
const code = async (booking: ReturnType<typeof book>) => {
  const result = await booking;
  return result.ok ? "ok" : result.error;
};
const limit = (value: string) =>
  saveRules(token, { travelPauseMinutes: "30", homePauseMinutes: "0", slotIntervalMinutes: "30", cutoffHour: "18", maxDaysAhead: "90", maxBookingsPerPhone: value });
// A booking stored directly, e.g. one that already started or a past one (the app books only from tomorrow).
const insertDirect = (phone: string, startsAt: string, endsAt: string, status = "pending") =>
  getDb().execute(sql`insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at,
      customer_name, customer_phone, status, form_token)
    values (${SERVICE_ID}, 'Klasická masáž zad', 60, 700, ${startsAt}, ${endsAt}, 'Test Limit', ${spaced(phone)}, ${status}, gen_random_uuid())`);
const setStatus = (id: string, status: string) => getDb().execute(sql`update bookings set status = ${status}, cancelled_by = ${status === "cancelled" ? "owner" : null} where id = ${id}`);
const bookingsOf = (phone: string) => rows(sql`select status from bookings where customer_phone = ${spaced(phone)} order by starts_at`);

describe("R-06 limit of future web bookings per phone", () => {
  test("R-06/AK1 with limit 2 the third future booking of one phone fails, pending and confirmed count alike", async () => {
    const phone = randomPhone();
    const first = await book(phone, "09:00");
    if (!first.ok) throw new Error(first.error);
    await setStatus(first.data.id, "confirmed");
    expect(await code(book(phone, "10:00"))).toBe("ok");
    expect(await code(book(phone, "11:00"))).toBe("PHONE_LIMIT");
    expect(await code(book(phone, "11:00", "2026-12-16"))).toBe("PHONE_LIMIT");
    expect(await bookingsOf(phone)).toEqual([{ status: "confirmed" }, { status: "pending" }]);
    // Another phone is not affected.
    expect(await code(book(randomPhone(), "11:00"))).toBe("ok");
  });

  test("R-06/AK1 a cancelled booking does not count", async () => {
    const phone = randomPhone();
    const first = await book(phone, "09:00");
    if (!first.ok) throw new Error(first.error);
    expect(await code(book(phone, "10:00"))).toBe("ok");
    await setStatus(first.data.id, "cancelled");
    expect(await code(book(phone, "11:00"))).toBe("ok");
  });

  test("R-06/AK1 a past booking and a massage running at the moment of sending do not count", async () => {
    const phone = randomPhone();
    // NOW is 11:00 in Prague on 7 November: one massage ended at 10:00, one runs 10:30-11:30.
    await insertDirect(phone, "2026-11-07 09:00+01", "2026-11-07 10:00+01");
    await insertDirect(phone, "2026-11-07 10:30+01", "2026-11-07 11:30+01");
    expect(await code(book(phone, "09:00"))).toBe("ok");
    expect(await code(book(phone, "10:00"))).toBe("ok");
    expect(await code(book(phone, "11:00"))).toBe("PHONE_LIMIT");
  });

  test("R-06/AK1 a booking starting exactly at the moment of sending does not count (future = starts later)", async () => {
    const phone = randomPhone();
    await insertDirect(phone, NOW.toISOString(), "2026-11-07 12:00+01");
    expect(await code(book(phone, "09:00"))).toBe("ok");
    expect(await code(book(phone, "10:00"))).toBe("ok");
  });

  test("R-06/AK2 the phone counts as the same number however it is written", async () => {
    const phone = randomPhone();
    expect(await code(book(`+420 ${spaced(phone)}`, "09:00"))).toBe("ok");
    expect(await code(book(phone, "10:00"))).toBe("ok");
    expect(await code(book(`+420${phone}`, "11:00"))).toBe("PHONE_LIMIT");
    expect(await code(book(spaced(phone), "12:00"))).toBe("PHONE_LIMIT");
  });

  test("R-06/AK3 two submissions for one phone at the same moment when one place is left: exactly one is saved", async () => {
    for (let round = 0; round < 5; round++) {
      const phone = randomPhone();
      expect(await code(book(phone, "09:00", "2026-12-17"))).toBe("ok");
      const results = await Promise.all([book(phone, "11:00", "2026-12-17"), book(phone, "13:00", "2026-12-17")].map(code));
      expect(results.sort()).toEqual(["PHONE_LIMIT", "ok"]);
      expect(await bookingsOf(phone)).toHaveLength(2);
      await getDb().execute(sql`delete from bookings where customer_name = 'Test Limit'`);
    }
  });
});

describe("R-06/AK5 bookings the owner wrote do not count", () => {
  const ownerBooks = async (phone: string, time: string) => {
    const result = await createManualBooking(
      token,
      { fields: { serviceId: SERVICE_ID, location: "studio", date: DAY, time, name: "Test Limit", phone, formToken: randomUUID() } },
      () => NOW,
    );
    if (!result.ok || result.data.status !== "saved") throw new Error(JSON.stringify(result));
    return result.data.bookingId;
  };

  test("R-06/AK5 two bookings written by the owner, one of them edited later, leave the phone its full limit on the web", async () => {
    const phone = randomPhone();
    await ownerBooks(phone, "09:00");
    const edited = await ownerBooks(phone, "10:00");
    const saved = await updateBooking(
      token,
      { bookingId: edited, version: 1, fields: { serviceId: SERVICE_ID, location: "studio", date: DAY, time: "10:00", name: "Test Limit", phone, note: "Upraveno" } },
      () => NOW,
    );
    expect(saved).toEqual({ ok: true, data: { status: "saved", changed: true } });
    expect(await rows(sql`select source from bookings where customer_phone = ${spaced(phone)} order by starts_at`)).toEqual([
      { source: "owner" },
      { source: "owner" },
    ]);

    expect(await code(book(phone, "11:00"))).toBe("ok");
    expect(await code(book(phone, "12:00"))).toBe("ok");
    expect(await code(book(phone, "13:00"))).toBe("PHONE_LIMIT");
    // The owner's operations do not check the limit: she can still write one more.
    await ownerBooks(phone, "14:00");
    expect(await bookingsOf(phone)).toHaveLength(5);
  });
});

describe("R-06/AK4 the owner sets the limit", () => {
  test.each([
    ["1", "ok"],
    ["10", "ok"],
    ["0", "INVALID_INPUT"],
    ["11", "INVALID_INPUT"],
    ["", "INVALID_INPUT"],
    ["2.5", "INVALID_INPUT"],
  ])("R-06/AK4 limit %j -> %s", async (value, expected) => {
    const result = await limit(value);
    expect(result.ok ? "ok" : result.error).toBe(expected);
    const [rules] = await rows(sql`select max_bookings_per_phone from booking_rules`);
    expect(rules.max_bookings_per_phone).toBe(expected === "ok" ? Number(value) : 2);
  });

  test("R-06/AK4 a changed limit applies to the next submission", async () => {
    const phone = randomPhone();
    expect((await limit("1")).ok).toBe(true);
    expect(await code(book(phone, "09:00"))).toBe("ok");
    expect(await code(book(phone, "10:00"))).toBe("PHONE_LIMIT");
    expect((await limit("3")).ok).toBe(true);
    expect(await code(book(phone, "10:00"))).toBe("ok");
    expect(await code(book(phone, "11:00"))).toBe("ok");
    expect(await code(book(phone, "12:00"))).toBe("PHONE_LIMIT");
  });

  test("R-06/AK4 lowering the limit below what a phone already has cancels nothing, only the next booking fails", async () => {
    const phone = randomPhone();
    expect(await code(book(phone, "09:00"))).toBe("ok");
    expect(await code(book(phone, "10:00"))).toBe("ok");
    expect((await limit("1")).ok).toBe(true);
    expect(await bookingsOf(phone)).toEqual([{ status: "pending" }, { status: "pending" }]);
    expect(await code(book(phone, "11:00"))).toBe("PHONE_LIMIT");
  });

  test("R-06/AK4 L-1/AK5 a change of the limit is written to the audit log as a change of the rules", async () => {
    const [{ id: start }] = await rows(sql`select coalesce(max(id), 0) as id from audit_log`);
    expect((await limit("4")).ok).toBe(true);
    expect(await rows(sql`select action, actor, entity_id, before, after from audit_log where id > ${start} order by id`)).toEqual([
      { action: "rules.updated", actor: "owner", entity_id: "booking_rules", before: { maxBookingsPerPhone: "2" }, after: { maxBookingsPerPhone: "4" } },
    ]);
  });
});

describe("L-1/AK5 creating a booking writes the place to the audit log", () => {
  test.each(["studio", "client_home"])("L-1/AK5 place %s", async (location) => {
    const result = await book(randomPhone(), "15:00", DAY, { location, address: "Dlouhá 12, Praha" });
    if (!result.ok) throw new Error(result.error);
    const [entry] = await rows(sql`select after from audit_log where entity_id = ${result.data.id} and action = 'booking.created'`);
    expect(entry.after).toMatchObject({ location });
  });
});
