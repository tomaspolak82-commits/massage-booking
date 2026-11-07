import { and, count, eq, gt, lt, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { loginAttempts, owner, sessions } from "./schema";

// Time windows use the database clock, so all app instances agree.
const attemptWindowStart = () => sql`now() - interval '15 minutes'`;
const sessionEnd = () => sql`now() + interval '12 hours'`;

// Recorded before the password is checked and counted as failed until it succeeds,
// so parallel attempts cannot slip past the limit (Codex review 2026-11-07).
export async function recordAttempt(clientKey: string): Promise<number> {
  const db = getDb();
  await db.delete(loginAttempts).where(lt(loginAttempts.attemptedAt, attemptWindowStart()));
  const [row] = await db.insert(loginAttempts).values({ clientKey }).returning({ id: loginAttempts.id });
  return row.id;
}

export async function countRecentFailures(clientKey: string): Promise<{ fromClient: number; total: number }> {
  const db = getDb();
  const recentFailed = and(gt(loginAttempts.attemptedAt, attemptWindowStart()), eq(loginAttempts.succeeded, false));
  const [fromClient] = await db
    .select({ n: count() })
    .from(loginAttempts)
    .where(and(recentFailed, eq(loginAttempts.clientKey, clientKey)));
  const [total] = await db.select({ n: count() }).from(loginAttempts).where(recentFailed);
  return { fromClient: fromClient.n, total: total.n };
}

export async function markSucceeded(attemptId: number) {
  await getDb().update(loginAttempts).set({ succeeded: true }).where(eq(loginAttempts.id, attemptId));
}

export async function findPasswordHash(): Promise<string | undefined> {
  const [row] = await getDb().select({ passwordHash: owner.passwordHash }).from(owner).where(eq(owner.id, 1));
  return row?.passwordHash;
}

// Created only if the password checked at login is still the stored one; the session remembers which
// password version it belongs to. Returns undefined when the password changed in the meantime.
export async function insertSession(tokenHash: string, checkedPasswordHash: string): Promise<Date | undefined> {
  // Expired sessions are useless; removing them at each login keeps the table small.
  await getDb().delete(sessions).where(lt(sessions.expiresAt, sql`now()`));
  const { rows } = await getDb().execute(sql`
    insert into ${sessions} (token_hash, expires_at, password_set_at)
    select ${tokenHash}, ${sessionEnd()}, ${owner.updatedAt} from ${owner}
    where ${owner.id} = 1 and ${owner.passwordHash} = ${checkedPasswordHash}
    returning expires_at`);
  const expiresAt = rows[0]?.expires_at;
  return expiresAt === undefined ? undefined : new Date(expiresAt as string | Date);
}

// Valid means not expired and made with the current password; checking never extends the session
// (spec Z-1/AK5, Z-1/AK6). The version is compared inside the database, without rounding to milliseconds.
export async function isValidSession(tokenHash: string): Promise<boolean> {
  const rows = await getDb()
    .select({ tokenHash: sessions.tokenHash })
    .from(sessions)
    .innerJoin(owner, and(eq(owner.id, 1), eq(owner.updatedAt, sessions.passwordSetAt)))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, sql`now()`)));
  return rows.length === 1;
}

export async function deleteSession(tokenHash: string) {
  await getDb().delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}
