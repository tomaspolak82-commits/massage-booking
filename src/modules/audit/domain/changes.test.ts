import { describe, expect, test } from "vitest";
import { changedValues } from "./changes";

describe("values kept in an audit entry of a change", () => {
  test("L-1/AK4 only changed values are kept, before and after", () => {
    expect(changedValues({ name: "A", priceCzk: "700", active: "true" }, { name: "B", priceCzk: "700", active: "true" })).toEqual({
      before: { name: "A" },
      after: { name: "B" },
    });
  });

  test("L-1/AK4 saving without a change gives no entry", () => {
    expect(changedValues({ opensAt: "09:00", closesAt: "17:00" }, { opensAt: "09:00", closesAt: "17:00" })).toBeNull();
  });

  test("a value present on one side only counts as changed", () => {
    expect(changedValues({ opensAt: "closed" }, { opensAt: "09:00", closesAt: "17:00" })).toEqual({
      before: { opensAt: "closed" },
      after: { opensAt: "09:00", closesAt: "17:00" },
    });
  });
});
