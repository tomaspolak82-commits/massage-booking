import "server-only";
import type { Tx } from "@/db/transaction";
import { ok, type Result } from "@/shared/result";
import type { AvailabilitySettings, Block, DayHours } from "./contracts";
import { findBlocks, findRules, findSchedule } from "./db/repository";

const hhmm = (value: string | null) => value?.slice(0, 5) ?? null;

// Schedule and rule parameters, read inside the caller's transaction (spec R-02 to R-05).
// The migrations insert all seven days and the single rules row; a missing row is a broken database.
export async function getAvailabilitySettings(tx: Tx): Promise<Result<AvailabilitySettings, never>> {
  const [days, rules] = await Promise.all([findSchedule(tx), findRules(tx)]);
  if (days.length !== 7 || !rules) throw new Error("settings rows are missing");
  const schedule = days.map((day): DayHours => {
    const opensAt = hhmm(day.opensAt);
    const closesAt = hhmm(day.closesAt);
    return opensAt && closesAt ? { opensAt, closesAt } : null;
  });
  const { travelPauseMinutes, homePauseMinutes, slotIntervalMinutes, cutoffHour, maxDaysAhead } = rules;
  return ok({ schedule, rules: { travelPauseMinutes, homePauseMinutes, slotIntervalMinutes, cutoffHour, maxDaysAhead } });
}

// Blocks overlapping [from, to), read inside the caller's transaction (spec R-01).
export async function listBlocks(tx: Tx, from: Date, to: Date): Promise<Result<Block[], never>> {
  return ok(await findBlocks(tx, from, to));
}
