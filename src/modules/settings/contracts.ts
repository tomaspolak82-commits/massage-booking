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
};

export type AvailabilitySettings = { schedule: WeeklySchedule; rules: BookingRules };

export type Block = { startsAt: Date; endsAt: Date };

// What the owner edits on the settings page (spec M-8, ch. 8).
export type OwnerSettings = AvailabilitySettings & { contactPhone: string };

// --- Inputs of the settings page. Form fields arrive as text; the database checks the same ranges (migrations/0006).

// "HH:MM" on a 5-minute step, 00:00 to 24:00 (spec M-8/AK2).
const clockTime = z.string().regex(/^(([01][0-9]|2[0-3]):[0-5][05]|24:00)$/);
const wholeNumber = z.string().trim().regex(/^[0-9]{1,6}$/);

const ScheduleDay = z.discriminatedUnion("closed", [
  z.object({ closed: z.literal(true) }),
  z.object({ closed: z.literal(false), opensAt: clockTime, closesAt: clockTime }),
]);

// Monday … Sunday. That a day opens before it closes is checked in domain/schedule.ts.
export const ScheduleInput = z.array(ScheduleDay).length(7);

// Ranges: spec M-8/AK3 (pauses also R-02/AK5).
export const RulesInput = z.object({
  travelPauseMinutes: wholeNumber.pipe(z.coerce.number<string>().int().min(0).max(60)),
  homePauseMinutes: wholeNumber.pipe(z.coerce.number<string>().int().min(0).max(60)),
  slotIntervalMinutes: wholeNumber.pipe(z.coerce.number<string>().pipe(z.literal([10, 15, 20, 30, 60]))),
  cutoffHour: wholeNumber.pipe(z.coerce.number<string>().int().min(0).max(23)),
  maxDaysAhead: wholeNumber.pipe(z.coerce.number<string>().int().min(1).max(365)),
});

// Czech phone number: optional +420, then nine digits, spaces allowed between groups (spec M-8/AK4).
export const ContactInput = z.object({
  phone: z.string().trim().regex(/^(\+420 ?)?[1-9][0-9]{2} ?[0-9]{3} ?[0-9]{3}$/),
});

export type SettingsError = "NOT_LOGGED_IN" | "INVALID_INPUT" | "CLOSES_BEFORE_OPENS";
