import { and, count, eq, gt, lt } from "drizzle-orm";
import { queries, type Tx } from "@/db/transaction";
import { bookingSubmissions, usedChallenges } from "./schema";

// Every function runs inside the booking's transaction, after the availability lock: two submissions with the
// same solution or from the same address see each other (R-18/AK2, R-18/AK3).

export async function isUsed(tx: Tx, challengeId: string): Promise<boolean> {
  const rows = await queries(tx).select({ id: usedChallenges.challengeId }).from(usedChallenges).where(eq(usedChallenges.challengeId, challengeId));
  return rows.length > 0;
}

// Returns false when the solution was used meanwhile (the primary key refused it).
export async function markUsed(tx: Tx, challengeId: string, expiresAt: Date): Promise<boolean> {
  const rows = await queries(tx)
    .insert(usedChallenges)
    .values({ challengeId, expiresAt })
    .onConflictDoNothing({ target: usedChallenges.challengeId })
    .returning({ id: usedChallenges.challengeId });
  return rows.length === 1;
}

export async function countSavedSince(tx: Tx, clientKey: string, since: Date): Promise<number> {
  const [row] = await queries(tx)
    .select({ total: count() })
    .from(bookingSubmissions)
    .where(and(eq(bookingSubmissions.clientKey, clientKey), gt(bookingSubmissions.savedAt, since)));
  return row?.total ?? 0;
}

export async function addSaved(tx: Tx, clientKey: string, savedAt: Date) {
  await queries(tx).insert(bookingSubmissions).values({ clientKey, savedAt });
}

// Expired solutions cannot be sent again (admitSubmission refuses them under the lock), and addresses are kept one hour.
export async function forgetOld(tx: Tx, expiredBefore: Date, savedBefore: Date) {
  await queries(tx).delete(usedChallenges).where(lt(usedChallenges.expiresAt, expiredBefore));
  await queries(tx).delete(bookingSubmissions).where(lt(bookingSubmissions.savedAt, savedBefore));
}
