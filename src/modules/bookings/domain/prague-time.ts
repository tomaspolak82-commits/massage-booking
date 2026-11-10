import { addDays } from "./calendar";

// Times are stored as instants (UTC) and shown in Europe/Prague (spec R-16; full rule and its criteria in phase 3).
const ZONE = "Europe/Prague";
const HOUR_MS = 3_600_000;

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

// The instant of a Prague wall-clock time that exists exactly once that day (spec R-16/AK4): null for a time skipped
// in March or repeated in October.
export function exactPragueInstant(date: string, time: string): Date | null {
  const instant = pragueToUtc(date, time);
  if (pragueDate(instant) !== date || pragueTime(instant) !== time) return null;
  const sameWallClock = (shift: number) => pragueTime(new Date(instant.getTime() + shift)) === time;
  return sameWallClock(-HOUR_MS) || sameWallClock(HOUR_MS) ? null : instant;
}

// The time a block covers (spec M-5/AK1): a whole Prague day midnight to midnight (23 or 25 hours on the days of a
// clock change), or from one wall-clock time to another on that day, both existing once (R-16/AK4).
export function blockRange(
  block: { date: string; wholeDay: true } | { date: string; wholeDay: false; from: string; to: string },
): { startsAt: Date; endsAt: Date } | "TIME_NOT_OFFERED" | "BLOCK_ENDS_BEFORE_START" {
  if (block.wholeDay) return { startsAt: pragueToUtc(block.date, "00:00"), endsAt: pragueToUtc(addDays(block.date, 1), "00:00") };
  const startsAt = exactPragueInstant(block.date, block.from);
  const endsAt = exactPragueInstant(block.date, block.to);
  if (!startsAt || !endsAt) return "TIME_NOT_OFFERED";
  return endsAt.getTime() > startsAt.getTime() ? { startsAt, endsAt } : "BLOCK_ENDS_BEFORE_START";
}
