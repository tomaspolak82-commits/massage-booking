import { describe, expect, test } from "vitest";
import { normalizePhone, phoneLimitReached } from "./phone";

describe("R-06/AK2 every spelling of one phone number is stored the same way", () => {
  test.each(["777123456", "777 123 456", "+420777123456", "+420 777 123 456", "+420 777123456", "777123 456"])(
    "R-06/AK2 %j -> 777 123 456",
    (phone) => {
      expect(normalizePhone(phone)).toBe("777 123 456");
    },
  );
});

describe("R-06/AK1 limit per phone", () => {
  test.each([
    [0, 2, false],
    [1, 2, false],
    [2, 2, true],
    [3, 2, true],
    [0, 1, false],
    [1, 1, true],
    [9, 10, false],
    [10, 10, true],
  ])("R-06/AK1 %i future booking(s) with limit %i: limit reached = %s", (count, limit, reached) => {
    expect(phoneLimitReached(count, limit)).toBe(reached);
  });
});
