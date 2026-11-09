// Prague calendar days "YYYY-MM-DD" as plain dates: adding days and finding a week never involves a time zone,
// so the day of a clock change is a day like any other here (spec R-16). Instants come from prague-time.ts.

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
// Days since 1970-01-01 of a calendar day; the difference of two is the number of days between them.
export const dayNumber = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / DAY_MS;

export function addDays(date: string, days: number): string {
  const shifted = new Date((dayNumber(date) + days) * DAY_MS);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

// 0 = Monday … 6 = Sunday
export function weekdayIndex(date: string): number {
  return (new Date(dayNumber(date) * DAY_MS).getUTCDay() + 6) % 7;
}

export type OverviewView = "day" | "week";

// Days of the owner's overview (spec M-2/AK3): the day itself, or Monday to Sunday of its week.
export function overviewDays(date: string, view: OverviewView): string[] {
  if (view === "day") return [date];
  const monday = addDays(date, -weekdayIndex(date));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
