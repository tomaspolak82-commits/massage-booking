import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { login } from "@/modules/auth";
import { bookingOptions, cancelBooking, confirmBooking, createBooking, saveSchedule } from "@/modules/bookings";
import { checkSchedule, getContactPhone, getOwnerSettings, saveContact, saveRules } from "@/modules/settings";
import { setOwnerPassword } from "../../scripts/owner-set-password.mjs";
import { bookingGuard, randomPhone } from "./support";

// The owner's settings page (spec M-8, R-02/AK5, R-03/AK3, R-05/AK5, L-1/AK4). Changes the schedule, rules and
// contact the whole app uses, so it is a shared-* file (runs after all other files, one at a time) and puts the
// defaults back after every test. Bookings are named "Test Nastavení" and removed after every test.
const PASSWORD = "correct horse battery staple";
const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f"; // seeded by migrations/0001, 60 minutes
const NOW = new Date("2026-11-07T10:00:00Z"); // Saturday, 11:00 in Prague
const WEDNESDAY = "2026-11-25";
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
let token: string;

async function rows(query: ReturnType<typeof sql>) {
  return (await getDb().execute(query)).rows as Record<string, unknown>[];
}
beforeAll(async () => {
  await setOwnerPassword(pool, PASSWORD);
  await getDb().execute(sql`delete from login_attempts`);
  // Since phase 6 a schedule leaving a booking outside the hours asks first (M-10/AK1). Browser tests share this
  // database and may leave bookings of their own (e.g. on a closed Saturday, M-4/AK1); they would make the schedule
  // tests here ask. Browser tests remove the same bookings at their start.
  await getDb().execute(sql`delete from bookings where customer_name like 'E2E %'`);
  const session = await login(PASSWORD, `test-${randomUUID()}`);
  if (!session.ok) throw new Error(session.error);
  token = session.data.token;
});
afterEach(async () => {
  await getDb().execute(sql`update weekly_schedule set closed = weekday > 5, opens_at = case when weekday <= 5 then time '09:00' end,
    closes_at = case when weekday <= 5 then time '17:00' end`);
  await getDb().execute(sql`update booking_rules set travel_pause_minutes = 30, home_pause_minutes = 0, slot_interval_minutes = 30,
    cutoff_hour = 18, max_days_ahead = 90, max_bookings_per_phone = 2`);
  await getDb().execute(sql`update contact set phone = '+420 123 456 789'`);
  await getDb().execute(sql`delete from bookings where customer_name = 'Test Nastavení'`);
});
afterAll(() => pool.end());

const open = (opensAt: string, closesAt: string) => ({ closed: false, opensAt, closesAt });
const closed = { closed: true };
const weekdays = () => [open("09:00", "17:00"), open("09:00", "17:00"), open("09:00", "17:00"), open("09:00", "17:00"), open("09:00", "17:00"), closed, closed];
const withWednesday = (day: unknown) => weekdays().map((d, i) => (i === 2 ? day : d));
const rules = (overrides: Record<string, string> = {}) => ({
  travelPauseMinutes: "30",
  homePauseMinutes: "0",
  slotIntervalMinutes: "30",
  cutoffHour: "18",
  maxDaysAhead: "90",
  maxBookingsPerPhone: "2",
  ...overrides,
});
const offered = async (date = WEDNESDAY, now = NOW) => {
  const options = await bookingOptions(SERVICE_ID, "studio", date, now);
  if (!options.ok) throw new Error(options.error);
  return options.data;
};
const book = async (date: string, time: string, now = NOW) =>
  createBooking({ serviceId: SERVICE_ID, location: "studio", date, time, name: "Test Nastavení", phone: randomPhone(), formToken: randomUUID() }, () => now, await bookingGuard());
const currentRules = async () => {
  const settings = await getOwnerSettings(token);
  if (!settings.ok) throw new Error(settings.error);
  return settings.data.rules;
};
const lastAuditId = async () => Number((await rows(sql`select coalesce(max(id), 0) as id from audit_log`))[0].id);
const auditSince = (id: number) => rows(sql`select action, actor, entity_id, before, after from audit_log where id > ${id} order by id`);

describe("schedule", () => {
  test("M-8/AK1 a changed working day shows in the offer right away; closing the day empties its offer", async () => {
    expect(await saveSchedule(token, withWednesday(open("10:00", "18:00")))).toEqual({ ok: true, data: null });
    const times = (await offered()).times;
    expect(times[0]).toBe("10:00");
    expect(times.at(-1)).toBe("17:00");

    expect(await saveSchedule(token, withWednesday(closed))).toEqual({ ok: true, data: null });
    expect((await offered()).times).toEqual([]);
    expect(await book(WEDNESDAY, "10:00")).toEqual({ ok: false, error: "DAY_CLOSED" });
  });

  test.each([
    [open("00:00", "24:00"), "ok"],
    [open("09:05", "16:55"), "ok"],
    [{ closed: false, opensAt: "09:00" }, "DAY_TIMES_MISSING"],
    [{ closed: false, closesAt: "17:00" }, "DAY_TIMES_MISSING"],
    [open("17:00", "09:00"), "CLOSES_BEFORE_OPENS"],
    [open("17:00", "17:00"), "CLOSES_BEFORE_OPENS"],
    [open("09:03", "17:00"), "DAY_TIME_FORMAT"],
    [open("09:00:30", "17:00"), "DAY_TIME_FORMAT"],
    [open("24:05", "24:00"), "DAY_TIME_FORMAT"],
  ])("M-8/AK2 Wednesday %j -> %s", async (day, expected) => {
    const result = await saveSchedule(token, withWednesday(day));
    expect(result.ok ? "ok" : result.error).toBe(expected);
  });

  test("M-8/AK2 a schedule without all seven days is not saved", async () => {
    expect(await saveSchedule(token, weekdays().slice(0, 6))).toEqual({ ok: false, error: "INVALID_INPUT" });
  });

  test("M-8/AK6 a closed day keeps its times for the owner, offers nothing, and reopening brings the times back", async () => {
    const wednesday = async () => {
      const settings = await getOwnerSettings(token);
      if (!settings.ok) throw new Error(settings.error);
      return settings.data.schedule[2];
    };
    expect(await saveSchedule(token, withWednesday({ closed: true, opensAt: "10:00", closesAt: "18:00" }))).toEqual({ ok: true, data: null });
    expect(await wednesday()).toEqual({ closed: true, opensAt: "10:00", closesAt: "18:00" });
    expect((await offered()).times).toEqual([]);
    expect(await book(WEDNESDAY, "10:00")).toEqual({ ok: false, error: "DAY_CLOSED" });

    expect(await saveSchedule(token, withWednesday(open("10:00", "18:00")))).toEqual({ ok: true, data: null });
    expect(await wednesday()).toEqual({ closed: false, opensAt: "10:00", closesAt: "18:00" });
    expect((await offered()).times[0]).toBe("10:00");
  });

  test.each([
    [{ closed: true, opensAt: "10:00", closesAt: "" }],
    [{ closed: true, opensAt: "18:00", closesAt: "10:00" }],
    [{ closed: true, opensAt: "nesmysl", closesAt: "10:00" }],
  ])("M-8/AK6 a closed day with unusable times %j is saved closed, without them", async (day) => {
    expect(await saveSchedule(token, withWednesday(day))).toEqual({ ok: true, data: null });
    const settings = await getOwnerSettings(token);
    if (!settings.ok) throw new Error(settings.error);
    expect(settings.data.schedule[2]).toEqual({ closed: true, opensAt: null, closesAt: null });
  });

  test("M-8/AK7 checkSchedule names every wrong day, so the page can say it at each of them", () => {
    const days = weekdays().map((d, i) => (i === 1 ? { closed: false, opensAt: "09:00", closesAt: "" } : i === 4 ? open("18:00", "09:00") : d));
    expect(checkSchedule(days)).toEqual({
      ok: true,
      data: [
        { weekday: 2, error: "DAY_TIMES_MISSING" },
        { weekday: 5, error: "CLOSES_BEFORE_OPENS" },
      ],
    });
    expect(checkSchedule(weekdays().slice(0, 6))).toEqual({ ok: false, error: "INVALID_INPUT" });
  });

  test("L-1/AK4 closing a day, changing the times it keeps and dropping them are each audited with the changed values only", async () => {
    const start = await lastAuditId();
    await saveSchedule(token, withWednesday({ closed: true, opensAt: "09:00", closesAt: "17:00" }));
    await saveSchedule(token, withWednesday({ closed: true, opensAt: "10:00", closesAt: "17:00" }));
    await saveSchedule(token, withWednesday(closed));
    const entry = (before: Record<string, string>, after: Record<string, string>) => ({
      action: "schedule.updated",
      actor: "owner",
      entity_id: "3",
      before,
      after,
    });
    expect(await auditSince(start)).toEqual([
      entry({ closed: "no" }, { closed: "yes" }),
      entry({ opensAt: "09:00" }, { opensAt: "10:00" }),
      entry({ opensAt: "10:00", closesAt: "17:00" }, { opensAt: "", closesAt: "" }),
    ]);
  });
});

describe("M-10 bookings outside a new schedule", () => {
  const bookingId = async (time: string) => {
    const result = await book(WEDNESDAY, time);
    if (!result.ok) throw new Error(result.error);
    return result.data.id;
  };
  const wednesdayOpens = async () => (await offered()).times[0];
  const asked = (result: Awaited<ReturnType<typeof saveSchedule>>) => {
    if (!result.ok || !result.data) throw new Error(JSON.stringify(result));
    return result.data;
  };
  const statuses = () => rows(sql`select status, version from bookings where customer_name = 'Test Nastavení' order by starts_at`);

  test("M-10/AK1 a schedule leaving a booking partly outside the hours lists it and saves only after the confirmation; the booking stays", async () => {
    const early = await bookingId("10:00");
    await bookingId("13:00");
    const late = await bookingId("16:00");
    await confirmBooking(token, late);
    const before = await statuses();

    // 10:30 to 16:30: the 10:00 booking starts before opening, the 16:00 one ends after closing; 13:00 fits.
    const first = asked(await saveSchedule(token, withWednesday(open("10:30", "16:30"))));
    expect(first.affected.map((booking) => booking.id)).toEqual([early, late]);
    expect(first.affected[0]).toMatchObject({ startsAt: new Date("2026-11-25T09:00:00Z"), endsAt: new Date("2026-11-25T10:00:00Z"), customerName: "Test Nastavení" });
    expect(first.affected[0].customerPhone).toMatch(/^\d{3} \d{3} \d{3}$/);
    expect(await wednesdayOpens()).toBe("09:00");

    // Another schedule or a forged fingerprint: asked again, nothing saved.
    expect(asked(await saveSchedule(token, withWednesday(open("10:30", "16:00")), first.fingerprint)).affected).toHaveLength(2);
    asked(await saveSchedule(token, withWednesday(open("10:30", "16:30")), "forged"));
    expect(await wednesdayOpens()).toBe("09:00");

    expect(await saveSchedule(token, withWednesday(open("10:30", "16:30")), first.fingerprint)).toEqual({ ok: true, data: null });
    expect((await offered()).times).not.toContain("10:00");
    expect(await wednesdayOpens() >= "10:30").toBe(true);
    expect(await statuses()).toEqual(before);
  });

  test("M-10/AK1 closing the day lists its pending and confirmed bookings, not a cancelled one", async () => {
    const pending = await bookingId("10:00");
    const confirmed = await bookingId("13:00");
    const cancelled = await bookingId("15:00");
    await confirmBooking(token, confirmed);
    await cancelBooking(token, { bookingId: cancelled, version: 1, cancelledBy: "client" });
    expect(asked(await saveSchedule(token, withWednesday(closed))).affected.map((booking) => booking.id)).toEqual([pending, confirmed]);
  });

  test("M-10/AK1 a running booking is listed, one that has already ended is not", async () => {
    await bookingId("10:00"); // 10:00 to 11:00 Prague time = 09:00 to 10:00 UTC
    const running = () => new Date("2026-11-25T09:30:00Z");
    const ended = () => new Date("2026-11-25T10:00:00Z");
    expect(asked(await saveSchedule(token, withWednesday(closed), undefined, running)).affected).toHaveLength(1);
    expect(await saveSchedule(token, withWednesday(closed), undefined, ended)).toEqual({ ok: true, data: null });
  });

  test("M-10/AK1 a booking added or changed between the warning and the confirmation asks again", async () => {
    const early = await bookingId("10:00");
    const first = asked(await saveSchedule(token, withWednesday(open("11:00", "17:00"))));
    await confirmBooking(token, early);
    const second = asked(await saveSchedule(token, withWednesday(open("11:00", "17:00")), first.fingerprint));
    expect(second.fingerprint).not.toBe(first.fingerprint);
    // A new booking that also starts before opening joins the list: asked again.
    const another = await bookingId("16:00");
    const third = asked(await saveSchedule(token, withWednesday(open("11:00", "16:30")), second.fingerprint));
    expect(third.affected.map((booking) => booking.id)).toEqual([early, another]);
    expect(await saveSchedule(token, withWednesday(open("11:00", "16:30")), third.fingerprint)).toEqual({ ok: true, data: null });
  });
});

describe("booking rules", () => {
  test.each([
    ["travelPauseMinutes", "0", true],
    ["travelPauseMinutes", "60", true],
    ["travelPauseMinutes", "61", false],
    ["travelPauseMinutes", "-1", false],
  ])("R-02/AK5 travel pause %s = %s is saved: %s", async (field, value, saved) => {
    const result = await saveRules(token, rules({ [field]: value }));
    expect(result.ok).toBe(saved);
    expect((await currentRules()).travelPauseMinutes).toBe(saved ? Number(value) : 30);
  });

  test.each([
    ["homePauseMinutes", "0", true],
    ["homePauseMinutes", "60", true],
    ["homePauseMinutes", "61", false],
    ["homePauseMinutes", "-1", false],
    ["slotIntervalMinutes", "10", true],
    ["slotIntervalMinutes", "60", true],
    ["slotIntervalMinutes", "25", false],
    ["slotIntervalMinutes", "", false],
    ["cutoffHour", "0", true],
    ["cutoffHour", "23", true],
    ["cutoffHour", "24", false],
    ["maxDaysAhead", "1", true],
    ["maxDaysAhead", "365", true],
    ["maxDaysAhead", "0", false],
    ["maxDaysAhead", "366", false],
    ["maxDaysAhead", "", false],
  ])("M-8/AK3 %s = %j is saved: %s", async (field, value, saved) => {
    const result = await saveRules(token, rules({ [field]: value }));
    expect(result.ok ? "ok" : result.error).toBe(saved ? "ok" : "INVALID_INPUT");
  });

  test("R-03/AK3 after changing the interval to 15 minutes, 9:15 is offered", async () => {
    expect((await offered()).times).not.toContain("09:15");
    await saveRules(token, rules({ slotIntervalMinutes: "15" }));
    expect((await offered()).times).toContain("09:15");
    expect((await book(WEDNESDAY, "09:15")).ok).toBe(true);
  });

  test("R-05/AK5 after changing the cutoff to 12:00 a booking for tomorrow passes at 11:59 and fails at 12:00", async () => {
    await saveRules(token, rules({ cutoffHour: "12" }));
    // Monday 2026-11-23 in Prague (UTC+1), booking for Tuesday.
    expect((await book("2026-11-24", "10:00", new Date("2026-11-23T10:59:00Z"))).ok).toBe(true);
    expect(await book("2026-11-24", "12:00", new Date("2026-11-23T11:00:00Z"))).toEqual({ ok: false, error: "BOOKING_CLOSED" });
  });

  test("R-05/AK5 after changing the furthest day to 30 days, day 30 passes and day 31 fails", async () => {
    await saveRules(token, rules({ maxDaysAhead: "30" }));
    const days = (await offered("2026-12-07")).days;
    expect(days.at(-1)).toBe("2026-12-07");
    expect((await book("2026-12-07", "15:00")).ok).toBe(true);
    expect(await book("2026-12-08", "15:00")).toEqual({ ok: false, error: "TOO_FAR_AHEAD" });
  });
});

describe("contact phone", () => {
  test.each([
    ["+420 777 888 999", true],
    ["+420777888999", true],
    ["777 888 999", true],
    ["777888999", true],
    ["+421 777 888 999", false],
    ["077 888 999", false],
    ["777 888 99", false],
    ["", false],
  ])("M-8/AK4 contact phone %j is saved: %s", async (phone, saved) => {
    const result = await saveContact(token, { phone });
    expect(result.ok).toBe(saved);
    expect(await getContactPhone()).toEqual({ ok: true, data: saved ? phone : "+420 123 456 789" });
  });
});

describe("login and audit", () => {
  test("M-7/AK3 without a login the settings cannot be read or changed", async () => {
    for (const badToken of [undefined, "not-a-session"]) {
      expect(await getOwnerSettings(badToken)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await saveSchedule(badToken, withWednesday(closed))).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await saveRules(badToken, rules({ cutoffHour: "12" }))).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await saveContact(badToken, { phone: "777 888 999" })).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
    expect((await offered()).times).toContain("09:00");
    expect((await currentRules()).cutoffHour).toBe(18);
    expect(await getContactPhone()).toEqual({ ok: true, data: "+420 123 456 789" });
  });

  test("L-1/AK4 changes of the schedule, rules and contact write entries with the changed values only; no change, no entry", async () => {
    const start = await lastAuditId();
    await saveSchedule(token, withWednesday(open("10:00", "17:00")));
    await saveSchedule(token, withWednesday(open("10:00", "17:00")));
    await saveRules(token, rules({ cutoffHour: "12" }));
    await saveRules(token, rules({ cutoffHour: "12" }));
    await saveContact(token, { phone: "777 888 999" });
    await saveContact(token, { phone: "777 888 999" });

    expect(await auditSince(start)).toEqual([
      { action: "schedule.updated", actor: "owner", entity_id: "3", before: { opensAt: "09:00" }, after: { opensAt: "10:00" } },
      { action: "rules.updated", actor: "owner", entity_id: "booking_rules", before: { cutoffHour: "18" }, after: { cutoffHour: "12" } },
      { action: "contact.updated", actor: "owner", entity_id: "contact", before: { phone: "+420 123 456 789" }, after: { phone: "777 888 999" } },
    ]);
  });

  test("L-1/AK4 when the audit entry cannot be written, the schedule change is not saved either", async () => {
    await getDb().execute(sql`alter table audit_log add constraint test_refuse_schedule_update check (action <> 'schedule.updated') not valid`);
    try {
      await expect(saveSchedule(token, withWednesday(closed))).rejects.toMatchObject({ cause: { code: "23514" } });
    } finally {
      await getDb().execute(sql`alter table audit_log drop constraint test_refuse_schedule_update`);
    }
    expect((await offered()).times).toContain("09:00");
  });
});
