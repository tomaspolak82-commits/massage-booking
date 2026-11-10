import { describe, expect, test } from "vitest";
import { normalizePhone } from "./phone";

describe("phone of a card", () => {
  test("M-6/AK4 every spelling of one number is stored as 777 123 456", () => {
    for (const spelling of ["777123456", "777 123 456", "+420777123456", "+420 777 123 456", "+420 777123456"]) {
      expect(normalizePhone(spelling), spelling).toBe("777 123 456");
    }
  });
});
