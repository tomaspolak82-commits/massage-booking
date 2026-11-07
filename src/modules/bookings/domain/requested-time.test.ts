import { describe, expect, test } from "vitest";
import { isOffered, offeredDays, offeredTimes } from "./requested-time";

describe("requested time grid (phase 2, no availability check)", () => {
  test("days run from tomorrow to today + 14, across a month end", () => {
    const days = offeredDays("2026-11-25");
    expect(days[0]).toBe("2026-11-26");
    expect(days.at(-1)).toBe("2026-12-09");
    expect(days).toHaveLength(14);
  });

  test("times run from 9:00 to 16:30 every 30 minutes", () => {
    const times = offeredTimes();
    expect(times[0]).toBe("09:00");
    expect(times.at(-1)).toBe("16:30");
    expect(times).toHaveLength(16);
  });

  test("today, day 15, 8:30, 17:00 and 9:15 are not offered; tomorrow 9:00 and day 14 at 16:30 are", () => {
    const today = "2026-11-07";
    expect(isOffered("2026-11-07", "10:00", today)).toBe(false);
    expect(isOffered("2026-11-22", "10:00", today)).toBe(false);
    expect(isOffered("2026-11-08", "08:30", today)).toBe(false);
    expect(isOffered("2026-11-08", "17:00", today)).toBe(false);
    expect(isOffered("2026-11-08", "09:15", today)).toBe(false);
    expect(isOffered("2026-11-08", "09:00", today)).toBe(true);
    expect(isOffered("2026-11-21", "16:30", today)).toBe(true);
  });
});
