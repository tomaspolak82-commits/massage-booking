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
