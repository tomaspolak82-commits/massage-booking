// Dates are shown in Prague time, in Czech (spec R-16, N-4).
const dateTime = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: "Europe/Prague",
  weekday: "long",
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const day = new Intl.DateTimeFormat("cs-CZ", { timeZone: "UTC", weekday: "long", day: "numeric", month: "numeric", year: "numeric" });

export function formatDateTime(instant: Date): string {
  return dateTime.format(instant);
}

// "YYYY-MM-DD" calendar day (already a Prague day) as Czech text.
export function formatDay(isoDay: string): string {
  return day.format(new Date(`${isoDay}T12:00:00Z`));
}

const time = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", hour: "2-digit", minute: "2-digit" });
const pragueDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" });

// Prague wall-clock time "10:00" of an instant (spec R-16).
export function formatTime(instant: Date): string {
  return time.format(instant);
}

// Prague calendar day "YYYY-MM-DD" of an instant, to place bookings under the days of the overview (M-2/AK3).
export function pragueDayOf(instant: Date): string {
  return pragueDay.format(instant);
}
