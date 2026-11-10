import { describe, expect, test } from "vitest";
import { blockRange, exactPragueInstant, pragueDate, pragueTime, pragueToUtc } from "./prague-time";

describe("Prague time (R-16)", () => {
  test("R-16/AK1 10:00 in Prague is stored as 9:00 UTC in winter and 8:00 UTC in summer, and shows back as 10:00", () => {
    const winter = pragueToUtc("2026-01-15", "10:00");
    const summer = pragueToUtc("2026-07-15", "10:00");
    expect(winter.toISOString()).toBe("2026-01-15T09:00:00.000Z");
    expect(summer.toISOString()).toBe("2026-07-15T08:00:00.000Z");
    expect([pragueDate(winter), pragueTime(winter)]).toEqual(["2026-01-15", "10:00"]);
    expect([pragueDate(summer), pragueTime(summer)]).toEqual(["2026-07-15", "10:00"]);
  });

  test("R-16/AK2 on the days the clock changes (last Sunday of March and of October) the chosen time shows back unchanged", () => {
    const march = pragueToUtc("2026-03-29", "10:00");
    const october = pragueToUtc("2026-10-25", "10:00");
    expect(march.toISOString()).toBe("2026-03-29T08:00:00.000Z");
    expect(october.toISOString()).toBe("2026-10-25T09:00:00.000Z");
    expect(pragueTime(march)).toBe("10:00");
    expect(pragueTime(october)).toBe("10:00");
  });

  test("the Prague date of an instant late in the UTC evening is already the next day", () => {
    expect(pragueDate(new Date("2026-11-07T23:30:00Z"))).toBe("2026-11-08");
  });
});

describe("block range (M-5/AK1, M-5/AK2)", () => {
  const hours = (range: ReturnType<typeof blockRange>) =>
    typeof range === "string" ? range : (range.endsAt.getTime() - range.startsAt.getTime()) / 3_600_000;

  test("M-5/AK1 a whole day runs from midnight to midnight in Prague: 24 hours, 25 on 2026-10-25, 23 on 2027-03-28", () => {
    expect(blockRange({ date: "2026-11-12", wholeDay: true })).toEqual({
      startsAt: new Date("2026-11-11T23:00:00Z"),
      endsAt: new Date("2026-11-12T23:00:00Z"),
    });
    expect(hours(blockRange({ date: "2026-10-25", wholeDay: true }))).toBe(25);
    expect(hours(blockRange({ date: "2027-03-28", wholeDay: true }))).toBe(23);
  });

  test("M-5/AK1 part of a day runs between two Prague wall-clock times", () => {
    expect(blockRange({ date: "2026-07-01", wholeDay: false, from: "09:05", to: "12:30" })).toEqual({
      startsAt: new Date("2026-07-01T07:05:00Z"),
      endsAt: new Date("2026-07-01T10:30:00Z"),
    });
    // 01:00 to 04:00 on the day the clock goes back holds four hours, not three.
    expect(hours(blockRange({ date: "2026-10-25", wholeDay: false, from: "01:00", to: "04:00" }))).toBe(4);
  });

  test("M-5/AK2 an end before or equal to the start is refused", () => {
    expect(blockRange({ date: "2026-11-12", wholeDay: false, from: "15:00", to: "14:00" })).toBe("BLOCK_ENDS_BEFORE_START");
    expect(blockRange({ date: "2026-11-12", wholeDay: false, from: "15:00", to: "15:00" })).toBe("BLOCK_ENDS_BEFORE_START");
  });

  test("R-16/AK4 a time skipped or repeated by the clock change is refused at either end", () => {
    expect(blockRange({ date: "2027-03-28", wholeDay: false, from: "02:30", to: "05:00" })).toBe("TIME_NOT_OFFERED");
    expect(blockRange({ date: "2026-10-25", wholeDay: false, from: "01:00", to: "02:30" })).toBe("TIME_NOT_OFFERED");
    expect(exactPragueInstant("2026-10-25", "03:00")).toEqual(new Date("2026-10-25T02:00:00Z"));
    expect(exactPragueInstant("2026-10-25", "02:00")).toBeNull();
    expect(exactPragueInstant("2027-03-28", "02:00")).toBeNull();
  });
});

describe("blocked time (M-5/AK1, M-5/AK2)", () => {
  const hours = (range: ReturnType<typeof blockRange>) => (typeof range === "string" ? range : (range.endsAt.getTime() - range.startsAt.getTime()) / 3_600_000);

  test("M-5/AK1 a whole day is Prague midnight to midnight: 24 hours, 23 in March and 25 in October", () => {
    expect(blockRange({ date: "2026-11-12", wholeDay: true })).toEqual({
      startsAt: new Date("2026-11-11T23:00:00Z"),
      endsAt: new Date("2026-11-12T23:00:00Z"),
    });
    expect(hours(blockRange({ date: "2027-03-28", wholeDay: true }))).toBe(23);
    expect(hours(blockRange({ date: "2026-10-25", wholeDay: true }))).toBe(25);
  });

  test("M-5/AK1 part of a day runs from one Prague wall-clock time to another", () => {
    expect(blockRange({ date: "2026-07-01", wholeDay: false, from: "09:00", to: "12:30" })).toEqual({
      startsAt: new Date("2026-07-01T07:00:00Z"),
      endsAt: new Date("2026-07-01T10:30:00Z"),
    });
  });

  test("M-5/AK2 a block ending before or when it starts is refused", () => {
    expect(blockRange({ date: "2026-11-12", wholeDay: false, from: "15:00", to: "14:00" })).toBe("BLOCK_ENDS_BEFORE_START");
    expect(blockRange({ date: "2026-11-12", wholeDay: false, from: "15:00", to: "15:00" })).toBe("BLOCK_ENDS_BEFORE_START");
  });

  test("R-16/AK4 a time skipped or repeated on a day of a clock change is refused, the hours around it are not", () => {
    expect(exactPragueInstant("2027-03-28", "02:30")).toBeNull();
    expect(exactPragueInstant("2026-10-25", "02:30")).toBeNull();
    expect(exactPragueInstant("2026-10-25", "03:00")).toEqual(new Date("2026-10-25T02:00:00Z"));
    expect(exactPragueInstant("2027-03-28", "01:55")).toEqual(new Date("2027-03-28T00:55:00Z"));
    expect(blockRange({ date: "2027-03-28", wholeDay: false, from: "01:00", to: "02:30" })).toBe("TIME_NOT_OFFERED");
    expect(hours(blockRange({ date: "2027-03-28", wholeDay: false, from: "01:00", to: "04:00" }))).toBe(2);
    expect(hours(blockRange({ date: "2026-10-25", wholeDay: false, from: "01:00", to: "04:00" }))).toBe(4);
  });
});
