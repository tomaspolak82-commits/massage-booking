import { describe, expect, test } from "vitest";
import { scheduleProblems, storedDay } from "./schedule";

const open = (opensAt: string, closesAt: string) => ({ closed: false, opensAt, closesAt });
const closed = (opensAt = "", closesAt = "") => ({ closed: true, opensAt, closesAt });

describe("problems of the schedule, day by day", () => {
  test.each([
    [[open("09:00", "17:00"), closed()], []],
    [[open("00:00", "24:00")], []],
    [[open("09:55", "10:00")], []],
    [[closed("17:00", "")], []],
    [[closed("nesmysl", "09:00")], []],
    [[open("17:00", "17:00")], [{ weekday: 1, error: "CLOSES_BEFORE_OPENS" }]],
    [[open("17:00", "09:00")], [{ weekday: 1, error: "CLOSES_BEFORE_OPENS" }]],
    [[open("09:00", "17:00"), open("10:00", "09:55")], [{ weekday: 2, error: "CLOSES_BEFORE_OPENS" }]],
    [[open("09:00", "")], [{ weekday: 1, error: "DAY_TIMES_MISSING" }]],
    [[open("", "17:00")], [{ weekday: 1, error: "DAY_TIMES_MISSING" }]],
    [[open("", "")], [{ weekday: 1, error: "DAY_TIMES_MISSING" }]],
    [[open("9:00", "17:00")], [{ weekday: 1, error: "DAY_TIME_FORMAT" }]],
    [[open("09:03", "17:00")], [{ weekday: 1, error: "DAY_TIME_FORMAT" }]],
    [[open("09:00", "24:05")], [{ weekday: 1, error: "DAY_TIME_FORMAT" }]],
    [
      [open("09:00", "17:00"), open("", "17:00"), closed(), open("10:00", "09:00"), open("9", "17:00")],
      [
        { weekday: 2, error: "DAY_TIMES_MISSING" },
        { weekday: 4, error: "CLOSES_BEFORE_OPENS" },
        { weekday: 5, error: "DAY_TIME_FORMAT" },
      ],
    ],
  ])("M-8/AK2 %j -> %j", (days, expected) => {
    expect(scheduleProblems(days)).toEqual(expected);
  });
});

describe("what is stored for one day", () => {
  test.each([
    [open("09:00", "17:00"), { closed: false, opensAt: "09:00", closesAt: "17:00" }],
    [closed("09:00", "17:00"), { closed: true, opensAt: "09:00", closesAt: "17:00" }],
    [closed(), { closed: true, opensAt: null, closesAt: null }],
    [closed("09:00", ""), { closed: true, opensAt: null, closesAt: null }],
    [closed("17:00", "09:00"), { closed: true, opensAt: null, closesAt: null }],
  ])("M-8/AK6 %j -> %j", (day, expected) => {
    expect(storedDay(day)).toEqual(expected);
  });
});
