// The card keeps the phone in the same stored form as the booking, "777 123 456" (spec M-6/AK4, R-08), so the
// suggestions by phone (M-6/AK1) find it. The same rule as bookings/domain/phone.ts: clients may not import bookings
// (direction bookings -> clients, rule A-6), and src/shared holds no business rules (S-1).
// The input has already passed the format check in contracts.ts: optional +420, then nine digits.
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "").slice(-9);
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}
