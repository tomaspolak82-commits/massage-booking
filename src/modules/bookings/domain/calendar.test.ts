import { describe, expect, test } from "vitest";
import { addDays, overviewDays, weekdayIndex } from "./calendar";

describe("calendar days", () => {
  test("M-2/AK3 a week runs Monday to Sunday, also across a month, a year and a clock change", () => {
    expect(overviewDays("2026-11-12", "week")).toEqual(["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"]);
    expect(overviewDays("2026-11-09", "week")[0]).toBe("2026-11-09");
    expect(overviewDays("2026-11-15", "week")[0]).toBe("2026-11-09");
    expect(overviewDays("2027-01-01", "week")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    // 2026-10-25 and 2026-03-29 are the Sundays of the clock change (R-16)
    expect(overviewDays("2026-10-25", "week")).toEqual(["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25"]);
    expect(overviewDays("2026-03-29", "week")[6]).toBe("2026-03-29");
  });

  test("M-2/AK3 the day view is the day itself", () => {
    expect(overviewDays("2026-10-25", "day")).toEqual(["2026-10-25"]);
  });

  test("days are added over month ends and leap days; Monday is 0", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(weekdayIndex("2026-11-09")).toBe(0);
    expect(weekdayIndex("2026-11-15")).toBe(6);
  });
});
