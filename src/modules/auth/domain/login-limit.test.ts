import { expect, test } from "vitest";
import { isLocked } from "./login-limit";

test("5 failures from one address and 20 in total are still allowed, one more is locked", () => {
  expect(isLocked({ fromClient: 5, total: 5 })).toBe(false);
  expect(isLocked({ fromClient: 6, total: 6 })).toBe(true);
  expect(isLocked({ fromClient: 1, total: 20 })).toBe(false);
  expect(isLocked({ fromClient: 1, total: 21 })).toBe(true);
});
