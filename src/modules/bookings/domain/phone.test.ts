import { describe, expect, test } from "vitest";
import { normalizePhone } from "./phone";

describe("R-06/AK2 every spelling of one phone number is stored the same way", () => {
  test.each(["777123456", "777 123 456", "+420777123456", "+420 777 123 456", "+420 777123456", "777123 456"])(
    "R-06/AK2 %j -> 777 123 456",
    (phone) => {
      expect(normalizePhone(phone)).toBe("777 123 456");
    },
  );
});
