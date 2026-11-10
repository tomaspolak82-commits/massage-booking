import { z } from "zod";

// Settings module: what other parts of the app may see (docs/architecture.md, "Tvar modulu").

// Working hours of one day in Prague wall-clock time ("HH:MM"), or null when closed.
export type DayHours = { opensAt: string; closesAt: string } | null;

// Index 0 = Monday … 6 = Sunday.
type WeeklySchedule = DayHours[];

type BookingRules = {
  travelPauseMinutes: number;
  homePauseMinutes: number;
  slotIntervalMinutes: number;
  cutoffHour: number;
  maxDaysAhead: number;
  maxBookingsPerPhone: number; // R-06
};

export type AvailabilitySettings = { schedule: WeeklySchedule; rules: BookingRules };

export type Block = { startsAt: Date; endsAt: Date };

// A block with its ID, for the owner's page that removes it (M-5/AK1).
export type StoredBlock = Block & { id: string };

// A block must end after it starts (spec M-5/AK2); the database checks the same (blocks_ends_after_start).
export type BlockError = "BLOCK_ENDS_BEFORE_START";

// One day as the owner sees it: a closed day keeps its last times, if it had any (spec M-8/AK6).
type OwnerDay = { closed: boolean; opensAt: string | null; closesAt: string | null };

// What the owner edits on the settings page (spec M-8, ch. 8). Schedule index 0 = Monday … 6 = Sunday.
export type OwnerSettings = { schedule: OwnerDay[]; rules: BookingRules; contactPhone: string };

// --- Inputs of the settings page. Form fields arrive as text; the database checks the same ranges (migrations/0006).

const wholeNumber = z.string().trim().regex(/^[0-9]{1,6}$/);

// Times as typed, possibly empty. What they must look like is checked day by day in domain/schedule.ts,
// so the owner learns which day is wrong (spec M-8/AK2).
const typedTime = z.string().trim().max(20).default("");
const ScheduleDay = z.object({ closed: z.boolean(), opensAt: typedTime, closesAt: typedTime });

// Monday … Sunday.
export const ScheduleInput = z.array(ScheduleDay).length(7);

// Ranges: spec M-8/AK3 (pauses also R-02/AK5).
export const RulesInput = z.object({
  travelPauseMinutes: wholeNumber.pipe(z.coerce.number<string>().int().min(0).max(60)),
  homePauseMinutes: wholeNumber.pipe(z.coerce.number<string>().int().min(0).max(60)),
  slotIntervalMinutes: wholeNumber.pipe(z.coerce.number<string>().pipe(z.literal([10, 15, 20, 30, 60]))),
  cutoffHour: wholeNumber.pipe(z.coerce.number<string>().int().min(0).max(23)),
  maxDaysAhead: wholeNumber.pipe(z.coerce.number<string>().int().min(1).max(365)),
  maxBookingsPerPhone: wholeNumber.pipe(z.coerce.number<string>().int().min(1).max(10)), // R-06/AK4
});

// Czech phone number: optional +420, then nine digits, spaces allowed between groups (spec M-8/AK4).
export const ContactInput = z.object({
  phone: z.string().trim().regex(/^(\+420 ?)?[1-9][0-9]{2} ?[0-9]{3} ?[0-9]{3}$/),
});

// What is wrong with one day of the schedule (spec M-8/AK2).
export type ScheduleDayError = "DAY_TIMES_MISSING" | "DAY_TIME_FORMAT" | "CLOSES_BEFORE_OPENS";
export type ScheduleProblem = { weekday: number; error: ScheduleDayError };

export type SettingsError = "NOT_LOGGED_IN" | "INVALID_INPUT" | ScheduleDayError;
