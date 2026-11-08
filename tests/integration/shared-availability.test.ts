import { randomInt, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { inTransaction } from "@/db/transaction";
import { bookingOptions, createBooking as createGuardedBooking } from "@/modules/bookings";
import { getAvailabilitySettings, listBlocks } from "@/modules/settings";
import { createChallenge, pbkdf2, solveChallenge } from "altcha/lib";

const { deriveKey } = pbkdf2;

// Every booking gets its own phone: the limit per phone (R-06) would refuse a third booking of one number.
const randomPhone = () => String(randomInt(700_000_000, 800_000_000));

// Every booking needs a solved ALTCHA challenge and its own address (R-18). The challenge is signed here with the
// test key and cost 1 so the tests stay fast; the server checks it like any other.
async function guard() {
  const challenge = await createChallenge({
    algorithm: "PBKDF2/SHA-256",
    cost: 1,
    deriveKey,
    expiresAt: new Date(Date.now() + 600_000),
    hmacSignatureSecret: String(process.env.ALTCHA_HMAC_KEY),
  });
  const solution = await solveChallenge({ challenge, deriveKey });
  return { altcha: Buffer.from(JSON.stringify({ challenge, solution })).toString("base64"), clientKey: `test-${randomUUID()}` };
}
const createBooking = async (input: unknown, clock: () => Date) => createGuardedBooking(input, clock, await guard());


// Changes the booking rules (they are global), so it is a shared-* file: these run after all other test files,
// one at a time (vitest.config.mts). This file books only on 7–11 December 2026 and puts blocks in 2031.
const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f"; // seeded by migrations/0001, 60 minutes
const NOW = new Date("2026-12-01T10:00:00Z"); // Tuesday, 11:00 in Prague
const clock = () => NOW;
const MONDAY = "2026-12-07";

const form = (time: string, date = MONDAY) => ({
  serviceId: SERVICE_ID,
  date,
  time,
  name: "Test Dostupnost",
  location: "studio",
  phone: randomPhone(),
  formToken: randomUUID(),
});
const offered = async (date = MONDAY) => {
  const options = await bookingOptions(SERVICE_ID, "studio", date, NOW);
  if (!options.ok) throw new Error(options.error);
  return options.data.times;
};
const setStatus = (id: string, status: string) => getDb().execute(sql`update bookings set status = ${status} where id = ${id}`);
const setHomePause = (minutes: number) => getDb().execute(sql`update booking_rules set home_pause_minutes = ${minutes}`);
async function book(time: string, date = MONDAY): Promise<string> {
  const result = await createBooking(form(time, date), clock);
  if (!result.ok) throw new Error(result.error);
  return result.data.id;
}

beforeEach(() => getDb().execute(sql`delete from bookings where starts_at >= '2026-12-07' and starts_at < '2026-12-12'`));
afterEach(async () => {
  await setHomePause(0);
  await getDb().execute(sql`delete from blocks where starts_at >= '2031-01-01' or (starts_at >= '2026-12-07' and starts_at < '2026-12-12')`);
});

describe("settings for availability", () => {
  test("defaults from the migration: Mon–Fri 9:00–17:00, weekend closed, rules from the spec", async () => {
    expect(await inTransaction((tx) => getAvailabilitySettings(tx))).toEqual({
      ok: true,
      data: {
        schedule: [...Array.from({ length: 5 }, () => ({ opensAt: "09:00", closesAt: "17:00" })), null, null],
        rules: { travelPauseMinutes: 30, homePauseMinutes: 0, slotIntervalMinutes: 30, cutoffHour: 18, maxDaysAhead: 90, maxBookingsPerPhone: 2 },
      },
    });
  });

  test("blocks are listed when they touch the range, not when they only meet its edge", async () => {
    await getDb().execute(sql`insert into blocks (starts_at, ends_at) values
      ('2031-01-06 08:00Z', '2031-01-06 09:00Z'), ('2031-01-06 11:00Z', '2031-01-06 12:00Z'), ('2031-01-06 12:00Z', '2031-01-06 13:00Z')`);
    const result = await inTransaction((tx) => listBlocks(tx, new Date("2031-01-06T09:00Z"), new Date("2031-01-06T12:00Z")));
    expect(result).toEqual({ ok: true, data: [{ startsAt: new Date("2031-01-06T11:00Z"), endsAt: new Date("2031-01-06T12:00Z") }] });
  });

  test("the schedule refuses a day that opens after it closes", async () => {
    await expect(getDb().execute(sql`update weekly_schedule set opens_at = '18:00' where weekday = 1`)).rejects.toMatchObject({
      cause: { code: "23514" },
    });
  });
});

describe("occupied time in the database (R-01)", () => {
  test("R-01/AK1 a pending booking occupies its time: it is not offered to another client and a submission for it fails", async () => {
    expect(await offered()).toContain("10:00");
    await book("10:00");
    expect(await offered()).not.toContain("10:00");
    expect(await createBooking(form("10:00"), clock)).toEqual({ ok: false, error: "SLOT_TAKEN" });
    expect(await createBooking(form("09:30"), clock)).toEqual({ ok: false, error: "SLOT_TAKEN" });
  });

  test("R-01/AK2 a confirmed booking occupies its time like a pending one", async () => {
    await setStatus(await book("10:00"), "confirmed");
    expect(await offered()).not.toContain("10:00");
    expect(await createBooking(form("10:00"), clock)).toEqual({ ok: false, error: "SLOT_TAKEN" });
  });

  test("R-01/AK4 after a booking is cancelled its time is offered again", async () => {
    await setStatus(await book("10:00"), "cancelled");
    expect(await offered()).toContain("10:00");
    expect((await createBooking(form("10:00"), clock)).ok).toBe(true);
  });

  test("R-01/AK3 a block stored in the database hides its time from the offer and refuses a submission for it", async () => {
    await getDb().execute(sql`insert into blocks (starts_at, ends_at) values ('2026-12-08 12:00+01', '2026-12-08 13:00+01')`);
    const times = await offered("2026-12-08");
    expect(times).toContain("11:00");
    expect(times).not.toContain("11:30");
    expect(times).not.toContain("12:30");
    expect(times).toContain("13:00");
    expect(await createBooking(form("12:00", "2026-12-08"), clock)).toEqual({ ok: false, error: "SLOT_TAKEN" });
  });

  test("R-01/AK9 a cancelled booking frees also the time its pause held", async () => {
    await setHomePause(15);
    const id = await book("09:00");
    expect(await offered()).not.toContain("10:00");
    await setStatus(id, "cancelled");
    expect(await offered()).toContain("10:00");
  });

  test("R-01/AK6 the database refuses an overlapping booking even when the write bypasses the application", async () => {
    const insert = (from: string, to: string, status = "pending") =>
      getDb().execute(sql`insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, status, form_token)
        values (${SERVICE_ID}, 'Klasická masáž zad', 60, 700, ${`2026-12-08 ${from}+01`}, ${`2026-12-08 ${to}+01`}, 'Mimo aplikaci', '777 000 111', ${status}, gen_random_uuid())`);
    await insert("10:00", "11:00");
    // 23P01 = exclusion_violation (PostgreSQL error codes)
    await expect(insert("10:59", "12:00")).rejects.toMatchObject({ cause: { code: "23P01" } });
    await expect(insert("09:00", "10:01", "confirmed")).rejects.toMatchObject({ cause: { code: "23P01" } });
    await expect(insert("11:00", "12:00")).resolves.toBeDefined();
    await expect(insert("10:30", "11:30", "cancelled")).resolves.toBeDefined();
  });

  test("R-01/AK7 two submissions for the same time at the same moment: exactly one is saved", async () => {
    const results = await Promise.all([createBooking(form("10:00", "2026-12-09"), clock), createBooking(form("10:00", "2026-12-09"), clock)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, error: "SLOT_TAKEN" }]);
  });

  test("R-01/AK8 two submissions at the same moment for neighbouring times that break the pause together: exactly one is saved", async () => {
    await setHomePause(15);
    const results = await Promise.all([createBooking(form("09:00", "2026-12-10"), clock), createBooking(form("10:00", "2026-12-10"), clock)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, error: "SLOT_TAKEN" }]);
  });
});

describe("what the client can pick (F-3)", () => {
  test("F-3/AK1 days from tomorrow to the furthest day; only free times of the chosen day for the chosen service", async () => {
    await book("13:00", "2026-12-11");
    const options = await bookingOptions(SERVICE_ID, "studio", "2026-12-11", NOW);
    expect(options.ok && options.data.days[0]).toBe("2026-12-02");
    expect(options.ok && options.data.days).toHaveLength(90);
    expect(options.ok && options.data.date).toBe("2026-12-11");
    expect(options.ok && options.data.times).toEqual([
      "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "14:00", "14:30", "15:00", "15:30", "16:00",
    ]);
    // an unknown day falls back to the first bookable day; a closed day offers nothing; an unknown service is refused
    const fallback = await bookingOptions(SERVICE_ID, "studio", "2020-01-01", NOW);
    expect(fallback.ok && fallback.data.date).toBe("2026-12-02");
    expect(await offered("2026-12-12")).toEqual([]);
    expect(await bookingOptions("not-a-service", "studio", MONDAY, NOW)).toEqual({ ok: false, error: "SERVICE_NOT_FOUND" });
  });
});
