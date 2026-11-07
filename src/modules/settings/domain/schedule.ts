// Spec M-8/AK2: an open day must open before it closes. Times are "HH:MM" (24:00 allowed), so text order is time order.
type Day = { closed: true } | { closed: false; opensAt: string; closesAt: string };

export function opensBeforeCloses(days: Day[]): boolean {
  return days.every((day) => day.closed || day.opensAt < day.closesAt);
}
