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
