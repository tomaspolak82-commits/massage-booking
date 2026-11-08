import { fail, ok, type Result } from "@/shared/result";
import { pragueDate, pragueTime, pragueToUtc } from "./prague-time";

// Which start times a client may book (spec R-01 to R-05, R-16). One function decides both what is offered
// and what a submission may save, so the two can never disagree (plan phase 3, T3).

export type Location = "studio" | "client_home";
type DayHours = { opensAt: string; closesAt: string } | null;
type Rules = {
  travelPauseMinutes: number;
  homePauseMinutes: number;
  slotIntervalMinutes: number;
  cutoffHour: number;
  maxDaysAhead: number;
};
type TimeRange = { startsAt: Date; endsAt: Date };

export type DayInput = {
  date: string; // Prague calendar day "YYYY-MM-DD"
  schedule: DayHours[]; // index 0 = Monday … 6 = Sunday
  rules: Rules;
  durationMinutes: number;
  location: Location; // of the new booking
  bookings: (TimeRange & { location: Location })[]; // bookings that occupy time: pending and confirmed (R-01)
  blocks: TimeRange[];
  now: Date;
};

export type StartError =
  | "BOOKING_CLOSED" // today, or tomorrow after the cutoff hour (R-05)
  | "TOO_FAR_AHEAD" // beyond the furthest day (R-05)
  | "DAY_CLOSED" // closed day (R-04/AK3)
  | "OUTSIDE_HOURS" // the service does not fit into the working hours (R-04)
  | "NOT_ON_GRID" // not a start of the interval grid (R-03)
  | "TIME_NOT_OFFERED" // a time that does not exist or repeats in Prague when the clock changes (R-16/AK4)
  | "SLOT_TAKEN"; // overlaps a booking or a block, or breaks the pause (R-01, R-02)

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const pad = (n: number) => String(n).padStart(2, "0");

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toTime = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const dayNumber = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / DAY_MS;

function addDays(date: string, days: number): string {
  const shifted = new Date((dayNumber(date) + days) * DAY_MS);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

// 0 = Monday … 6 = Sunday
const weekdayIndex = (date: string) => (new Date(dayNumber(date) * DAY_MS).getUTCDay() + 6) % 7;

// Days the client can pick (F-3/AK1): from tomorrow to the furthest day, all in Prague calendar days.
export function bookableDays(now: Date, maxDaysAhead: number): string[] {
  const today = pragueDate(now);
  return Array.from({ length: maxDaysAhead }, (_, i) => addDays(today, i + 1));
}

// R-05: never today; tomorrow only before the cutoff hour (calendar day, R-05/AK7); at most maxDaysAhead days ahead.
function dayError(date: string, rules: Rules, now: Date): StartError | undefined {
  const daysAhead = dayNumber(date) - dayNumber(pragueDate(now));
  if (daysAhead <= 0) return "BOOKING_CLOSED";
  if (daysAhead === 1 && pragueTime(now) >= `${pad(rules.cutoffHour)}:00`) return "BOOKING_CLOSED";
  if (daysAhead > rules.maxDaysAhead) return "TOO_FAR_AHEAD";
  return undefined;
}

// R-16/AK4: the wall-clock time must exist exactly once in Prague (not skipped in March, not repeated in October).
function existsOnce(date: string, minutes: number, instant: Date): boolean {
  const time = toTime(minutes);
  if (pragueDate(instant) !== date || pragueTime(instant) !== time) return false;
  const sameWallClock = (shift: number) => pragueTime(new Date(instant.getTime() + shift)) === time;
  return !sameWallClock(-HOUR_MS) && !sameWallClock(HOUR_MS);
}

const overlaps = (a: TimeRange, b: TimeRange, gapMs: number) =>
  a.startsAt.getTime() < b.endsAt.getTime() + gapMs && b.startsAt.getTime() < a.endsAt.getTime() + gapMs;

// Can a booking of this service start at `time` on input.date? Returns the instants to store.
export function checkStart(input: DayInput, time: string): Result<TimeRange, StartError> {
  const { date, rules, durationMinutes } = input;
  const closedOrTooFar = dayError(date, rules, input.now);
  if (closedOrTooFar) return fail(closedOrTooFar);

  const hours = input.schedule[weekdayIndex(date)];
  if (!hours) return fail("DAY_CLOSED");

  const start = toMinutes(time);
  const opens = toMinutes(hours.opensAt);
  if (start < opens || start >= 24 * 60) return fail("OUTSIDE_HOURS");
  if ((start - opens) % rules.slotIntervalMinutes !== 0) return fail("NOT_ON_GRID");

  const startsAt = pragueToUtc(date, toTime(start));
  if (!existsOnce(date, start, startsAt)) return fail("TIME_NOT_OFFERED");
  // The end is compared as an instant: real minutes count on the days the clock changes, and closing at 24:00
  // means midnight at the start of the next day (Codex review of phase 3).
  const endsAt = new Date(startsAt.getTime() + durationMinutes * MINUTE_MS);
  const closesAt = hours.closesAt === "24:00" ? pragueToUtc(addDays(date, 1), "00:00") : pragueToUtc(date, hours.closesAt);
  if (endsAt.getTime() > closesAt.getTime()) return fail("OUTSIDE_HOURS");

  const wanted = { startsAt, endsAt };
  // Blocks occupy time but need no pause around them (R-01/AK3, R-02/AK7).
  if (input.blocks.some((block) => overlaps(wanted, block, 0))) return fail("SLOT_TAKEN");
  // Pause between two massages of the same day: travel pause when either is at the client, else the pause at home.
  // Before the day's first and after its last massage no pause is needed, also towards another day (R-02, R-02/AK4).
  const clash = input.bookings.some((booking) => {
    const atClient = input.location === "client_home" || booking.location === "client_home";
    const sameDay = pragueDate(booking.startsAt) === date;
    const pause = !sameDay ? 0 : atClient ? rules.travelPauseMinutes : rules.homePauseMinutes;
    return overlaps(wanted, booking, pause * MINUTE_MS);
  });
  if (clash) return fail("SLOT_TAKEN");
  return ok(wanted);
}

// Free start times of the day, in Prague wall-clock time (F-3, R-01 to R-05).
export function freeStarts(input: DayInput): string[] {
  const hours = input.schedule[weekdayIndex(input.date)];
  if (!hours) return [];
  const starts: string[] = [];
  for (let minute = toMinutes(hours.opensAt); minute < 24 * 60; minute += input.rules.slotIntervalMinutes) {
    if (checkStart(input, toTime(minute)).ok) starts.push(toTime(minute));
  }
  return starts;
}
