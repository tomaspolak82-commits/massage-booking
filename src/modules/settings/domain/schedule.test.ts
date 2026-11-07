import { describe, expect, test } from "vitest";
import { opensBeforeCloses } from "./schedule";

const open = (opensAt: string, closesAt: string) => ({ closed: false as const, opensAt, closesAt });
const closed = { closed: true as const };

describe("order of opening and closing time", () => {
  test.each([
    [[open("09:00", "17:00"), closed], true],
    [[open("00:00", "24:00")], true],
    [[open("09:55", "10:00")], true],
    [[open("17:00", "17:00")], false],
    [[open("17:00", "09:00")], false],
    [[open("09:00", "17:00"), open("10:00", "09:55")], false],
  ])("M-8/AK2 %j opens before it closes: %s", (days, expected) => {
    expect(opensBeforeCloses(days)).toBe(expected);
  });
});
