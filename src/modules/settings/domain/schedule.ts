// Spec M-8/AK2 and M-8/AK6: what one day of the schedule may look like and what gets stored.
// Times are "HH:MM" (24:00 allowed), so text order is time order.
type TypedDay = { closed: boolean; opensAt: string; closesAt: string };
type DayError = "DAY_TIMES_MISSING" | "DAY_TIME_FORMAT" | "CLOSES_BEFORE_OPENS";
type StoredDay = { closed: boolean; opensAt: string | null; closesAt: string | null };

// "HH:MM" on a 5-minute step, 00:00 to 24:00.
const CLOCK_TIME = /^(([01][0-9]|2[0-3]):[0-5][05]|24:00)$/;

function timesError(day: TypedDay): DayError | null {
  if (!day.opensAt || !day.closesAt) return "DAY_TIMES_MISSING";
  if (!CLOCK_TIME.test(day.opensAt) || !CLOCK_TIME.test(day.closesAt)) return "DAY_TIME_FORMAT";
  return day.opensAt < day.closesAt ? null : "CLOSES_BEFORE_OPENS";
}

// One entry per wrong day (ISO weekday, 1 = Monday). A closed day is never wrong: a checked "Zavřeno" wins over
// whatever times are typed in.
export function scheduleProblems(days: TypedDay[]): { weekday: number; error: DayError }[] {
  return days.flatMap((day, index) => {
    const error = day.closed ? null : timesError(day);
    return error ? [{ weekday: index + 1, error }] : [];
  });
}

// A closed day keeps its times when they would make a valid open day, so reopening it brings them back;
// other times typed into a closed day are dropped (they never reach the offer).
export function storedDay(day: TypedDay): StoredDay {
  if (timesError(day)) return { closed: day.closed, opensAt: null, closesAt: null };
  return { closed: day.closed, opensAt: day.opensAt, closesAt: day.closesAt };
}
