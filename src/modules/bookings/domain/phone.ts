// One Czech phone number has many spellings (777123456, +420 777 123 456 …). The booking stores one of them,
// "777 123 456", so the limit per phone (R-06/AK2) sees every spelling as the same number (plan phase 5, T2).
// The input has already passed the format check in contracts.ts (R-08): optional +420, then nine digits.
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "").slice(-9);
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}
