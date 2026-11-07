import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { inTransaction } from "@/db/transaction";
import { getAvailabilitySettings, listBlocks } from "@/modules/settings";

// Read-only checks of the default settings; blocks use a far-away year, so other test files never see them.
afterEach(() => getDb().execute(sql`delete from blocks where starts_at >= '2031-01-01'`));

describe("settings for availability", () => {
  test("defaults from the migration: Mon–Fri 9:00–17:00, weekend closed, rules from the spec", async () => {
    const result = await inTransaction((tx) => getAvailabilitySettings(tx));

    expect(result).toEqual({
      ok: true,
      data: {
        schedule: [
          ...Array.from({ length: 5 }, () => ({ opensAt: "09:00", closesAt: "17:00" })),
          null,
          null,
        ],
        rules: { travelPauseMinutes: 30, homePauseMinutes: 0, slotIntervalMinutes: 30, cutoffHour: 18, maxDaysAhead: 90 },
      },
    });
  });

  test("blocks are listed when they touch the range, not when they only meet its edge", async () => {
    await getDb().execute(sql`insert into blocks (starts_at, ends_at) values
      ('2031-01-06 08:00Z', '2031-01-06 09:00Z'),
      ('2031-01-06 11:00Z', '2031-01-06 12:00Z'),
      ('2031-01-06 12:00Z', '2031-01-06 13:00Z')`);

    const result = await inTransaction((tx) => listBlocks(tx, new Date("2031-01-06T09:00Z"), new Date("2031-01-06T12:00Z")));

    expect(result).toEqual({
      ok: true,
      data: [{ startsAt: new Date("2031-01-06T11:00Z"), endsAt: new Date("2031-01-06T12:00Z") }],
    });
  });

  test("the schedule refuses a day that opens after it closes", async () => {
    await expect(getDb().execute(sql`update weekly_schedule set opens_at = '18:00' where weekday = 1`)).rejects.toMatchObject({
      cause: { code: "23514" },
    });
  });
});
