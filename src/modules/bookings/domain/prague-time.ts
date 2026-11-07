// Times are stored as instants (UTC) and shown in Europe/Prague (spec R-16; full rule and its criteria in phase 3).
const ZONE = "Europe/Prague";

const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function pragueParts(instant: Date) {
  const parts = Object.fromEntries(formatter.formatToParts(instant).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

// Calendar date in Prague, "YYYY-MM-DD".
export function pragueDate(instant: Date): string {
  return pragueParts(instant).date;
}

// Wall-clock time in Prague, "HH:MM".
export function pragueTime(instant: Date): string {
  return pragueParts(instant).time;
}

function wallClockAsUtc(date: string, time: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return Date.UTC(year, month - 1, day, hour, minute);
}

// Prague offset from UTC at the given instant, in milliseconds.
function offsetAt(instantMs: number): number {
  const { date, time } = pragueParts(new Date(instantMs));
  return wallClockAsUtc(date, time) - instantMs;
}

// Instant of a Prague wall-clock time. Two passes handle the offset change around daylight saving time;
// the times offered in phase 2 (9:00–16:30) never fall into the skipped or repeated night hour.
export function pragueToUtc(date: string, time: string): Date {
  const guess = wallClockAsUtc(date, time);
  const first = guess - offsetAt(guess);
  return new Date(guess - offsetAt(first));
}
