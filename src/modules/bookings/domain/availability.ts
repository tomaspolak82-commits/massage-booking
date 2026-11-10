import { fail, ok, type Result } from "@/shared/result";
import { addDays, dayNumber, weekdayIndex } from "./calendar";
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
const pad = (n: number) => String(n).padStart(2, "0");

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toTime = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

// Days the client can pick (F-3/AK1): from tomorrow to the furthest day, all in Prague calendar days.
export function bookableDays(now: Date, maxDaysAhead: number): string[] {
  const today = pragueDate(now);
  return Array.from({ length: maxDaysAhead }, (_, i) => addDays(today, i + 1));
}

// R-05: never today; tomorrow only before the cutoff hour (calendar day, R-05/AK7); at most maxDaysAhead days ahead.
function dayError(date: string, rules: Rules, now: Date): "BOOKING_CLOSED" | "TOO_FAR_AHEAD" | undefined {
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

// The rules the owner may break after a warning (R-07, plan phase 6, T2): the same codes as the client's errors,
// plus PAUSE, which the client sees as SLOT_TAKEN. Overlap (R-01) and a time that does not exist once (R-16) never.
export type Violation = "BOOKING_CLOSED" | "TOO_FAR_AHEAD" | "DAY_CLOSED" | "OUTSIDE_HOURS" | "NOT_ON_GRID" | "PAUSE";
export type HardStartError = "TIME_NOT_OFFERED" | "SLOT_TAKEN" | "OUTSIDE_HOURS";
type Finding = { code: Violation; breakable: true } | { code: HardStartError; breakable: false };

// Every rule a start at `time` on input.date breaks, in the order the client's form has always reported them
// (plan phase 6, T2: one list of rules for the client and the owner). Checking stops only where nothing further can
// be computed: a time outside the day or one that does not exist once in Prague.
function assessStart(input: DayInput, time: string): { findings: Finding[]; range?: TimeRange } {
  const { date, rules, durationMinutes } = input;
  const findings: Finding[] = [];
  const breaks = (code: Violation) => findings.push({ code, breakable: true });

  const closedOrTooFar = dayError(date, rules, input.now);
  if (closedOrTooFar) breaks(closedOrTooFar);

  const hours = input.schedule[weekdayIndex(date)];
  if (!hours) breaks("DAY_CLOSED");

  const start = toMinutes(time);
  if (start >= 24 * 60) return { findings: [...findings, { code: "OUTSIDE_HOURS", breakable: false }] };
  if (hours) {
    const opens = toMinutes(hours.opensAt);
    // Both are listed for the owner (R-07/AK1, Codex review of phase 6); the client sees the first one, as before.
    if (start < opens) breaks("OUTSIDE_HOURS");
    if ((start - opens) % rules.slotIntervalMinutes !== 0) breaks("NOT_ON_GRID");
  }

  const startsAt = pragueToUtc(date, toTime(start));
  if (!existsOnce(date, start, startsAt)) return { findings: [...findings, { code: "TIME_NOT_OFFERED", breakable: false }] };
  // The end is compared as an instant: real minutes count on the days the clock changes, and closing at 24:00
  // means midnight at the start of the next day (Codex review of phase 3).
  const endsAt = new Date(startsAt.getTime() + durationMinutes * MINUTE_MS);
  if (hours) {
    const closesAt = hours.closesAt === "24:00" ? pragueToUtc(addDays(date, 1), "00:00") : pragueToUtc(date, hours.closesAt);
    if (endsAt.getTime() > closesAt.getTime() && !findings.some((f) => f.code === "OUTSIDE_HOURS")) breaks("OUTSIDE_HOURS");
  }

  const wanted = { startsAt, endsAt };
  // Blocks occupy time but need no pause around them (R-01/AK3, R-02/AK7).
  if (input.blocks.some((block) => overlaps(wanted, block, 0))) findings.push({ code: "SLOT_TAKEN", breakable: false });
  // Pause between two massages of the same day: travel pause when either is at the client, else the pause at home.
  // Before the day's first and after its last massage no pause is needed, also towards another day (R-02, R-02/AK4).
  // Overlapping time is never allowed (R-01); only a shorter pause can be (R-07/AK1).
  if (input.bookings.some((booking) => overlaps(wanted, booking, 0))) findings.push({ code: "SLOT_TAKEN", breakable: false });
  const tooClose = input.bookings.some((booking) => {
    const atClient = input.location === "client_home" || booking.location === "client_home";
    const sameDay = pragueDate(booking.startsAt) === date;
    const pause = !sameDay ? 0 : atClient ? rules.travelPauseMinutes : rules.homePauseMinutes;
    return overlaps(wanted, booking, pause * MINUTE_MS);
  });
  if (tooClose && !findings.some((f) => f.code === "SLOT_TAKEN")) breaks("PAUSE");
  return { findings, range: wanted };
}

// Can a client's booking of this service start at `time` on input.date? Any broken rule refuses it, with the code
// of the first one. Returns the instants to store.
export function checkStart(input: DayInput, time: string): Result<TimeRange, StartError> {
  const { findings, range } = assessStart(input, time);
  const first = findings[0];
  if (first) return fail(first.code === "PAUSE" ? "SLOT_TAKEN" : first.code);
  if (!range) throw new Error("a start without findings has its time range");
  return ok(range);
}

// The owner's booking or edit (R-07): overlap and a time that does not exist once are refused; the other broken
// rules come back as warnings, each once, for the owner to confirm (R-07/AK1, R-07/AK2, R-07/AK4).
export function checkOwnerStart(input: DayInput, time: string): Result<TimeRange & { violations: Violation[] }, HardStartError> {
  const { findings, range } = assessStart(input, time);
  const hard = findings.find((finding) => !finding.breakable);
  if (hard) return fail(hard.code as HardStartError);
  if (!range) throw new Error("a start without a hard finding has its time range");
  const violations = [...new Set(findings.map((finding) => finding.code as Violation))];
  return ok({ ...range, violations });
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

// Whether a booking lies wholly inside the working hours of its Prague day (spec M-10/AK1): false on a closed day,
// or when it starts before opening or ends after closing. Opening and closing are compared as instants, like the
// offer does, so the days of a clock change and closing at 24:00 count real time.
export function insideHours(booking: TimeRange, schedule: DayHours[]): boolean {
  const date = pragueDate(booking.startsAt);
  const hours = schedule[weekdayIndex(date)];
  if (!hours) return false;
  const opensAt = pragueToUtc(date, hours.opensAt);
  const closesAt = hours.closesAt === "24:00" ? pragueToUtc(addDays(date, 1), "00:00") : pragueToUtc(date, hours.closesAt);
  return booking.startsAt.getTime() >= opensAt.getTime() && booking.endsAt.getTime() <= closesAt.getTime();
}
