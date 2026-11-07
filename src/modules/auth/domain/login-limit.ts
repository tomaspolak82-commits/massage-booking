// Spec Z-1/AK3: at most 5 failed attempts from one IP address and 20 in total within 15 minutes.
// The count includes the attempt being decided, so the 6th attempt from one address is refused.
const PER_CLIENT = 5;
const TOTAL = 20;

export function isLocked(failures: { fromClient: number; total: number }): boolean {
  return failures.fromClient > PER_CLIENT || failures.total > TOTAL;
}
