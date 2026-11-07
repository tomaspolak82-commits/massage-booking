import { describe, expect, test } from "vitest";
import { pragueDate, pragueTime, pragueToUtc } from "./prague-time";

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
