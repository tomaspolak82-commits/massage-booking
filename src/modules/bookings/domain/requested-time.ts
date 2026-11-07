// Phase 2 only: the client picks a requested time from a fixed grid, without any availability check
// (occupied time is rule R-01 in phase 3, which replaces this grid). Days are Prague calendar days.
const FIRST_DAY = 1; // tomorrow
const LAST_DAY = 14;
const FIRST_MINUTE = 9 * 60;
const LAST_MINUTE = 16 * 60 + 30;
const STEP_MINUTES = 30;

const pad = (n: number) => String(n).padStart(2, "0");

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

export function offeredDays(todayInPrague: string): string[] {
  return Array.from({ length: LAST_DAY - FIRST_DAY + 1 }, (_, i) => addDays(todayInPrague, FIRST_DAY + i));
}

export function offeredTimes(): string[] {
  const times: string[] = [];
  for (let minute = FIRST_MINUTE; minute <= LAST_MINUTE; minute += STEP_MINUTES) {
    times.push(`${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`);
  }
  return times;
}

export function isOffered(date: string, time: string, todayInPrague: string): boolean {
  return offeredDays(todayInPrague).includes(date) && offeredTimes().includes(time);
}
