import { describe, expect, test } from "vitest";
import { bookableDays, checkOwnerStart, checkStart, type DayInput, freeStarts, insideHours, type Location } from "./availability";
import { pragueDate, pragueTime } from "./prague-time";

// Default demo settings (migration 0004): Mon–Fri 9:00–17:00, weekend closed.
const WORKDAY = { opensAt: "09:00", closesAt: "17:00" };
const SCHEDULE = [WORKDAY, WORKDAY, WORKDAY, WORKDAY, WORKDAY, null, null];
const RULES = { travelPauseMinutes: 30, homePauseMinutes: 0, slotIntervalMinutes: 30, cutoffHour: 18, maxDaysAhead: 90 };

// 2026-12-01 is a Tuesday; 11:00 in Prague (winter, UTC+1). The day used below, 2026-12-07, is a Monday.
const NOW = new Date("2026-12-01T10:00:00Z");
const MONDAY = "2026-12-07";
// Instant of a Prague wall-clock time in winter (UTC+1), for building bookings and blocks.
const at = (date: string, time: string) => new Date(`${date}T${time}:00+01:00`);
const booking = (from: string, to: string, location: Location = "studio", date = MONDAY) => ({
  startsAt: at(date, from),
  endsAt: at(date, to),
  location,
});
const block = (from: string, to: string, date = MONDAY) => ({ startsAt: at(date, from), endsAt: at(date, to) });

function day(overrides: Partial<DayInput> = {}): DayInput {
  return {
    date: MONDAY,
    schedule: SCHEDULE,
    rules: RULES,
    durationMinutes: 60,
    location: "studio",
    bookings: [],
    blocks: [],
    now: NOW,
    ...overrides,
  };
}
const error = (input: DayInput, time: string) => {
  const result = checkStart(input, time);
  return result.ok ? "ok" : result.error;
};

describe("start times on the grid (R-03)", () => {
  test("R-03/AK1 with a 30 minute interval 9:00 and 9:30 are offered; 9:15 is not offered and not accepted", () => {
    expect(freeStarts(day()).slice(0, 3)).toEqual(["09:00", "09:30", "10:00"]);
    expect(freeStarts(day())).not.toContain("09:15");
    expect(error(day(), "09:15")).toBe("NOT_ON_GRID");
  });

  test("R-03/AK2 the grid starts with the working hours: opening at 9:15 offers 9:15, 9:45 …", () => {
    const late = { opensAt: "09:15", closesAt: "17:00" };
    const input = day({ schedule: [late, ...SCHEDULE.slice(1)] });
    expect(freeStarts(input).slice(0, 3)).toEqual(["09:15", "09:45", "10:15"]);
    expect(error(input, "09:30")).toBe("NOT_ON_GRID");
  });

  test("R-03/AK4 a booking ending off the grid does not shift it: after 10:00–10:45 the next start is 11:00", () => {
    const input = day({ bookings: [booking("10:00", "10:45")] });
    const offered = freeStarts(input);
    expect(offered).not.toContain("10:30");
    expect(offered).not.toContain("10:45");
    expect(offered).toContain("11:00");
    expect(error(input, "10:45")).toBe("NOT_ON_GRID");
  });
});

describe("working hours (R-04)", () => {
  test("R-04/AK1 a 60 minute service in 9:00–17:00: 16:00 passes, 16:30 does not", () => {
    expect(error(day(), "16:00")).toBe("ok");
    expect(error(day(), "16:30")).toBe("OUTSIDE_HOURS");
    expect(freeStarts(day()).at(-1)).toBe("16:00");
  });

  test("R-04/AK2 a start exactly at 9:00 passes; earlier times are neither offered nor accepted", () => {
    expect(error(day(), "09:00")).toBe("ok");
    expect(error(day(), "08:30")).toBe("OUTSIDE_HOURS");
    expect(freeStarts(day())[0]).toBe("09:00");
  });

  test("R-04/AK3 a closed day offers no time", () => {
    const saturday = day({ date: "2026-12-05" });
    expect(freeStarts(saturday)).toEqual([]);
    expect(error(saturday, "10:00")).toBe("DAY_CLOSED");
  });

  test("R-04 a service ending exactly at midnight lies inside working hours that close at 24:00 (Codex review)", () => {
    const toMidnight = Array(7).fill({ opensAt: "22:00", closesAt: "24:00" });
    expect(freeStarts(day({ schedule: toMidnight }))).toEqual(["22:00", "22:30", "23:00"]);
  });

  test("R-04/AK4 a service longer than the working day, or a whole-day block, offers no time", () => {
    expect(freeStarts(day({ durationMinutes: 8 * 60 + 30 }))).toEqual([]);
    expect(freeStarts(day({ durationMinutes: 8 * 60 }))).toEqual(["09:00"]);
    expect(freeStarts(day({ blocks: [block("00:00", "23:59")] }))).toEqual([]);
  });
});

describe("occupied time (R-01)", () => {
  test("R-01/AK3 a block occupies its time: no booking is offered or accepted over it", () => {
    const input = day({ blocks: [block("12:00", "13:00")] });
    const offered = freeStarts(input);
    expect(offered).toContain("11:00");
    expect(offered).not.toContain("11:30");
    expect(offered).not.toContain("12:00");
    expect(offered).not.toContain("12:30");
    expect(offered).toContain("13:00");
    expect(error(input, "12:30")).toBe("SLOT_TAKEN");
  });

  test("R-01/AK5 a booking ending at 10:00 and the next one at 10:00 do not overlap; one minute of overlap does", () => {
    expect(error(day({ bookings: [booking("09:00", "10:00")] }), "10:00")).toBe("ok");
    expect(error(day({ bookings: [booking("09:00", "10:01")] }), "10:00")).toBe("SLOT_TAKEN");
    expect(error(day({ bookings: [booking("10:59", "12:00")] }), "10:00")).toBe("SLOT_TAKEN");
  });
});

describe("pauses between massages (R-02)", () => {
  const everyMinute = { ...RULES, slotIntervalMinutes: 1 };

  test("R-02/AK1 both at home with no pause at home: 9:00–10:00 and the next from 10:00 pass", () => {
    expect(error(day({ bookings: [booking("09:00", "10:00")] }), "10:00")).toBe("ok");
  });

  test("R-02/AK2 one of them at the client, travel pause 30: a gap of 29 minutes fails, 30 minutes passes", () => {
    const input = day({ rules: everyMinute, bookings: [booking("09:00", "10:00", "client_home")] });
    expect(error(input, "10:29")).toBe("SLOT_TAKEN");
    expect(error(input, "10:30")).toBe("ok");
  });

  test("R-02/AK3 the travel pause applies both ways: client → home and home → client", () => {
    const clientThenHome = day({ rules: everyMinute, bookings: [booking("09:00", "10:00", "client_home")] });
    const homeThenClient = day({ rules: everyMinute, location: "client_home", bookings: [booking("09:00", "10:00")] });
    const clientBeforeHome = day({ rules: everyMinute, bookings: [booking("11:00", "12:00", "client_home")] });
    expect(error(clientThenHome, "10:15")).toBe("SLOT_TAKEN");
    expect(error(homeThenClient, "10:15")).toBe("SLOT_TAKEN");
    expect(error(clientBeforeHome, "09:45")).toBe("SLOT_TAKEN");
    expect(error(clientBeforeHome, "09:30")).toBe("ok");
  });

  test("R-02/AK4 a massage at the client right at the start and right at the end of the day passes", () => {
    const atClient = day({ location: "client_home" });
    expect(error(atClient, "09:00")).toBe("ok");
    expect(error(atClient, "16:00")).toBe("ok");
    expect(error(day({ location: "client_home", bookings: [booking("09:00", "10:00", "client_home")] }), "16:00")).toBe("ok");
  });

  test("R-02/AK4 no pause is needed towards the previous or next day, also when the working day reaches midnight (Codex review)", () => {
    const wholeDay = Array(7).fill({ opensAt: "00:00", closesAt: "24:00" });
    const lateYesterday = { startsAt: at("2026-12-06", "23:00"), endsAt: at("2026-12-06", "23:50"), location: "client_home" as const };
    const earlyTomorrow = { startsAt: at("2026-12-08", "00:10"), endsAt: at("2026-12-08", "01:00"), location: "client_home" as const };
    const input = day({ schedule: wholeDay, location: "client_home", bookings: [lateYesterday, earlyTomorrow] });
    expect(error(input, "00:00")).toBe("ok");
    expect(error(input, "23:00")).toBe("ok");
  });

  test("R-02/AK6 pause at home 15 with interval 30: after 9:00–10:00 at home, 10:00 is neither offered nor accepted, 10:30 is", () => {
    const input = day({ rules: { ...RULES, homePauseMinutes: 15 }, bookings: [booking("09:00", "10:00")] });
    expect(freeStarts(input)).not.toContain("10:00");
    expect(error(input, "10:00")).toBe("SLOT_TAKEN");
    expect(freeStarts(input)).toContain("10:30");
  });

  test("R-02/AK7 no pause is needed between a massage and a block: at the client until 12:00 before a block from 12:00", () => {
    expect(error(day({ location: "client_home", blocks: [block("12:00", "13:00")] }), "11:00")).toBe("ok");
    expect(error(day({ location: "client_home", blocks: [block("08:00", "09:00")] }), "09:00")).toBe("ok");
  });
});

describe("how early and how far ahead (R-05)", () => {
  // Tuesday 2026-12-01 at a given Prague (winter) time.
  const tuesdayAt = (time: string) => at("2026-12-01", time);

  test("R-05/AK1 a booking for tomorrow sent today at 17:59 passes", () => {
    expect(error(day({ date: "2026-12-02", now: tuesdayAt("17:59") }), "09:00")).toBe("ok");
  });

  test("R-05/AK2 a booking for tomorrow sent today at 18:00 does not pass", () => {
    const input = day({ date: "2026-12-02", now: tuesdayAt("18:00") });
    expect(error(input, "09:00")).toBe("BOOKING_CLOSED");
    expect(freeStarts(input)).toEqual([]);
  });

  test("R-05/AK3 a booking for today never passes", () => {
    for (const time of ["00:00", "08:00", "11:00", "23:59"]) {
      expect(error(day({ date: "2026-12-01", now: tuesdayAt(time) }), "16:00"), time).toBe("BOOKING_CLOSED");
    }
  });

  test("R-05/AK4 today + 90 days passes, today + 91 days does not", () => {
    // 2026-12-01 + 90 = 2027-03-01 (Monday), + 91 = 2027-03-02 (Tuesday)
    expect(error(day({ date: "2027-03-01" }), "10:00")).toBe("ok");
    expect(error(day({ date: "2027-03-02" }), "10:00")).toBe("TOO_FAR_AHEAD");
  });

  test("R-05/AK6 the cutoff is in Prague time also on the days the clock changes", () => {
    // 2026-03-29 summer time starts (UTC+2): 17:59 Prague = 15:59 UTC. Tomorrow is Monday.
    expect(error(day({ date: "2026-03-30", now: new Date("2026-03-29T15:59:00Z") }), "09:00")).toBe("ok");
    expect(error(day({ date: "2026-03-30", now: new Date("2026-03-29T16:00:00Z") }), "09:00")).toBe("BOOKING_CLOSED");
    // 2026-10-25 winter time starts (UTC+1): 17:59 Prague = 16:59 UTC.
    expect(error(day({ date: "2026-10-26", now: new Date("2026-10-25T16:59:00Z") }), "09:00")).toBe("ok");
    expect(error(day({ date: "2026-10-26", now: new Date("2026-10-25T17:00:00Z") }), "09:00")).toBe("BOOKING_CLOSED");
  });

  test("R-05/AK7 the cutoff counts calendar days: for Monday, Sunday 17:59 passes and Sunday 18:00 does not", () => {
    expect(error(day({ now: at("2026-12-06", "17:59") }), "09:00")).toBe("ok");
    expect(error(day({ now: at("2026-12-06", "18:00") }), "09:00")).toBe("BOOKING_CLOSED");
  });

  test("R-05/AK8 a closed day at today + 90 offers nothing, and today + 91 is not offered either", () => {
    // 2026-12-06 + 90 = 2027-03-06 (Saturday), + 91 = Sunday
    const now = at("2026-12-06", "10:00");
    expect(freeStarts(day({ date: "2027-03-06", now }))).toEqual([]);
    expect(error(day({ date: "2027-03-07", now, schedule: Array(7).fill(WORKDAY) }), "10:00")).toBe("TOO_FAR_AHEAD");
    expect(bookableDays(now, 90).at(-1)).toBe("2027-03-06");
  });
});

describe("days to pick (F-3)", () => {
  test("F-3/AK1 the days run from tomorrow to the furthest day, across a month end", () => {
    const days = bookableDays(NOW, 90);
    expect(days[0]).toBe("2026-12-02");
    expect(days).toHaveLength(90);
    expect(days).toContain("2027-01-01");
    expect(days.at(-1)).toBe("2027-03-01");
    expect(bookableDays(at("2026-12-01", "23:30"), 90)[0]).toBe("2026-12-02");
  });
});

describe("Prague time on the grid (R-16)", () => {
  const allWeek = (hours: { opensAt: string; closesAt: string }) => Array(7).fill(hours);

  test("R-16/AK3 a booking made in winter for a summer day keeps the chosen Prague time, and the other way round", () => {
    const summer = checkStart(day({ date: "2026-04-06", now: new Date("2026-02-15T10:00:00Z") }), "10:00");
    expect(summer.ok && summer.data.startsAt.toISOString()).toBe("2026-04-06T08:00:00.000Z");
    const winter = checkStart(day({ date: "2026-11-02", now: new Date("2026-10-01T10:00:00Z") }), "10:00");
    expect(winter.ok && winter.data.startsAt.toISOString()).toBe("2026-11-02T09:00:00.000Z");
    expect(winter.ok && [pragueDate(winter.data.startsAt), pragueTime(winter.data.startsAt)]).toEqual(["2026-11-02", "10:00"]);
  });

  test("R-16/AK4 the days of the clock change offer the same grid; a skipped or repeated time is not offered", () => {
    const daytime = allWeek(WORKDAY);
    const march = day({ date: "2026-03-29", now: new Date("2026-03-20T10:00:00Z"), schedule: daytime });
    const october = day({ date: "2026-10-25", now: new Date("2026-10-20T10:00:00Z"), schedule: daytime });
    expect(freeStarts(march)).toEqual(freeStarts(day({ schedule: daytime })));
    expect(freeStarts(october)).toEqual(freeStarts(day({ schedule: daytime })));

    const night = allWeek({ opensAt: "01:00", closesAt: "05:00" });
    const short = { durationMinutes: 30 };
    // 2:00–3:00 does not exist on 2026-03-29; 2:00–3:00 happens twice on 2026-10-25.
    // 1:30 exists once; its 30 minutes end at 3:00 on the wall clock, still inside the hours (Codex review).
    expect(freeStarts({ ...march, ...short, schedule: night })).toEqual(["01:00", "01:30", "03:00", "03:30", "04:00", "04:30"]);
    expect(error({ ...march, ...short, schedule: night }, "02:30")).toBe("TIME_NOT_OFFERED");
    expect(freeStarts({ ...october, ...short, schedule: night })).toEqual(["01:00", "01:30", "03:00", "03:30", "04:00", "04:30"]);
    expect(error({ ...october, ...short, schedule: night }, "02:00")).toBe("TIME_NOT_OFFERED");
  });
});

describe("the owner's booking or edit (R-07)", () => {
  const owner = (input: DayInput, time: string) => {
    const result = checkOwnerStart(input, time);
    return result.ok ? result.data.violations : result.error;
  };

  test("R-07/AK1 each rule the client may not break comes back as a warning; a time breaking none has no warning", () => {
    expect(owner(day(), "10:00")).toEqual([]);
    expect(owner(day(), "09:15")).toEqual(["NOT_ON_GRID"]);
    expect(owner(day(), "08:30")).toEqual(["OUTSIDE_HOURS"]);
    expect(owner(day(), "16:30")).toEqual(["OUTSIDE_HOURS"]);
    expect(owner(day({ date: "2026-12-12" }), "10:00")).toEqual(["DAY_CLOSED"]);
    expect(owner(day({ date: "2026-12-01" }), "15:00")).toEqual(["BOOKING_CLOSED"]);
    expect(owner(day({ date: "2026-12-02", now: new Date("2026-12-01T17:00:00Z") }), "10:00")).toEqual(["BOOKING_CLOSED"]);
    expect(owner(day({ date: "2027-03-02" }), "10:00")).toEqual(["TOO_FAR_AHEAD"]);
    // At the client right after a massage until 10:00 without the 30 minute travel pause.
    expect(owner(day({ location: "client_home", bookings: [booking("09:00", "10:00")] }), "10:00")).toEqual(["PAUSE"]);
    expect(owner(day({ location: "client_home", bookings: [booking("09:00", "10:00")] }), "10:30")).toEqual([]);
  });

  test("R-07/AK1 several broken rules are all named, each once", () => {
    expect(owner(day({ date: "2026-12-01" }), "16:45")).toEqual(["BOOKING_CLOSED", "NOT_ON_GRID", "OUTSIDE_HOURS"]);
    expect(owner(day({ date: "2026-12-12" }), "23:30")).toEqual(["DAY_CLOSED"]);
    expect(owner(day(), "07:00")).toEqual(["OUTSIDE_HOURS"]);
  });

  test("R-07/AK1 a start before opening and off the grid names both rules; the client still sees the first (Codex review of phase 6)", () => {
    expect(owner(day(), "08:15")).toEqual(["OUTSIDE_HOURS", "NOT_ON_GRID"]);
    expect(checkStart(day(), "08:15")).toEqual({ ok: false, error: "OUTSIDE_HOURS" });
  });

  test("R-07/AK2 overlap with a booking or a block is refused, never a warning; touching is not overlap", () => {
    expect(owner(day({ bookings: [booking("10:00", "11:00")] }), "10:30")).toBe("SLOT_TAKEN");
    expect(owner(day({ bookings: [booking("10:00", "11:00")] }), "09:30")).toBe("SLOT_TAKEN");
    expect(owner(day({ blocks: [block("12:00", "13:00")] }), "11:30")).toBe("SLOT_TAKEN");
    // Also outside the hours: overlap wins, the owner cannot confirm it away.
    expect(owner(day({ date: "2026-12-12", bookings: [booking("10:00", "11:00", "studio", "2026-12-12")] }), "10:00")).toBe("SLOT_TAKEN");
    expect(owner(day({ bookings: [booking("10:00", "11:00")] }), "11:00")).toEqual([]);
  });

  test("R-07/AK4 a time that does not exist or repeats in Prague is refused, never a warning", () => {
    const night = Array(7).fill({ opensAt: "01:00", closesAt: "05:00" });
    const short = { durationMinutes: 30, schedule: night };
    expect(owner(day({ ...short, date: "2026-03-29", now: new Date("2026-03-20T10:00:00Z") }), "02:30")).toBe("TIME_NOT_OFFERED");
    expect(owner(day({ ...short, date: "2026-10-25", now: new Date("2026-10-20T10:00:00Z") }), "02:00")).toBe("TIME_NOT_OFFERED");
    // On a closed day too, where no grid applies.
    expect(owner(day({ date: "2026-03-29", now: new Date("2026-03-20T10:00:00Z") }), "02:30")).toBe("TIME_NOT_OFFERED");
  });
});

describe("bookings inside the working hours (M-10/AK1)", () => {
  // Monday to Friday 9:00-17:00, Wednesday until 24:00, weekend closed.
  const week = [
    { opensAt: "09:00", closesAt: "17:00" },
    { opensAt: "09:00", closesAt: "17:00" },
    { opensAt: "09:00", closesAt: "24:00" },
    { opensAt: "09:00", closesAt: "17:00" },
    { opensAt: "09:00", closesAt: "17:00" },
    null,
    null,
  ];
  const at = (start: string, end: string) => ({ startsAt: new Date(start), endsAt: new Date(end) });

  test.each([
    ["the whole working day", at("2026-11-12T08:00:00Z", "2026-11-12T16:00:00Z"), true],
    ["starting before opening", at("2026-11-12T07:55:00Z", "2026-11-12T08:55:00Z"), false],
    ["ending after closing", at("2026-11-12T15:30:00Z", "2026-11-12T16:30:00Z"), false],
    ["on a closed day", at("2026-11-14T09:00:00Z", "2026-11-14T10:00:00Z"), false],
    ["until 24:00 on a day closing at 24:00", at("2026-11-11T22:00:00Z", "2026-11-11T23:00:00Z"), true],
    ["over midnight", at("2026-11-11T22:30:00Z", "2026-11-11T23:30:00Z"), false],
  ])("%s -> %s", (_, booking, inside) => {
    expect(insideHours(booking, week)).toBe(inside);
  });

  test("on the Sunday of the clock change in October 01:00 to 04:00 local time is four real hours", () => {
    const sunday = [null, null, null, null, null, null, { opensAt: "01:00", closesAt: "04:00" }];
    // 2026-10-25: 01:00 CEST = 23:00Z the day before, 04:00 CET = 03:00Z; four real hours.
    expect(insideHours(at("2026-10-24T23:00:00Z", "2026-10-25T03:00:00Z"), sunday)).toBe(true);
    expect(insideHours(at("2026-10-24T23:00:00Z", "2026-10-25T03:05:00Z"), sunday)).toBe(false);
  });
});
