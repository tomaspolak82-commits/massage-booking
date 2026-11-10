import { and, asc, eq, gt, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { inTransaction, lockAvailabilityWrites, queries, type Tx } from "@/db/transaction";
import { blocks, bookingRules, contact, weeklySchedule } from "./schema";

// Changes of settings own their transaction (audit joins it) and take the availability lock first:
// a booking never passes against rules that are being changed (plan phase 4, T5).
export function withTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return inTransaction(work);
}

export async function lockSettingsWrites(tx: Tx) {
  await lockAvailabilityWrites(tx);
}

export function findSchedule(tx: Tx) {
  return queries(tx).select().from(weeklySchedule).orderBy(asc(weeklySchedule.weekday));
}

export async function findRules(tx: Tx) {
  const [row] = await queries(tx).select().from(bookingRules).where(eq(bookingRules.id, 1));
  return row;
}

export async function findContactPhone(tx?: Tx): Promise<string | undefined> {
  const db = tx ? queries(tx) : getDb();
  const [row] = await db.select({ phone: contact.phone }).from(contact).where(eq(contact.id, 1));
  return row?.phone;
}

// Blocks that touch the time range [from, to).
export function findBlocks(tx: Tx, from: Date, to: Date) {
  return queries(tx)
    .select({ startsAt: blocks.startsAt, endsAt: blocks.endsAt })
    .from(blocks)
    .where(and(lt(blocks.startsAt, to), gt(blocks.endsAt, from)))
    .orderBy(asc(blocks.startsAt));
}

// The same with IDs, soonest first, for the owner's page of blocks.
export function findBlocksWithIds(tx: Tx, from: Date, to: Date) {
  return queries(tx)
    .select({ id: blocks.id, startsAt: blocks.startsAt, endsAt: blocks.endsAt })
    .from(blocks)
    .where(and(lt(blocks.startsAt, to), gt(blocks.endsAt, from)))
    .orderBy(asc(blocks.startsAt), asc(blocks.id));
}

export async function insertBlock(tx: Tx, range: { startsAt: Date; endsAt: Date }) {
  const [row] = await queries(tx).insert(blocks).values(range).returning({ id: blocks.id });
  return row;
}

// Returns the deleted block, or undefined when there was none with this ID.
export async function deleteBlock(tx: Tx, id: string) {
  const [row] = await queries(tx).delete(blocks).where(eq(blocks.id, id)).returning({ startsAt: blocks.startsAt, endsAt: blocks.endsAt });
  return row;
}

export async function updateDay(tx: Tx, weekday: number, day: { closed: boolean; opensAt: string | null; closesAt: string | null }) {
  await queries(tx).update(weeklySchedule).set(day).where(eq(weeklySchedule.weekday, weekday));
}

type RuleValues = {
  travelPauseMinutes: number;
  homePauseMinutes: number;
  slotIntervalMinutes: number;
  cutoffHour: number;
  maxDaysAhead: number;
  maxBookingsPerPhone: number;
};

export async function updateRules(tx: Tx, values: RuleValues) {
  await queries(tx).update(bookingRules).set(values).where(eq(bookingRules.id, 1));
}

export async function updateContactPhone(tx: Tx, phone: string) {
  await queries(tx).update(contact).set({ phone }).where(eq(contact.id, 1));
}
