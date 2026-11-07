import { and, asc, eq, gt, lt } from "drizzle-orm";
import { queries, type Tx } from "@/db/transaction";
import { blocks, bookingRules, weeklySchedule } from "./schema";

export function findSchedule(tx: Tx) {
  return queries(tx).select().from(weeklySchedule).orderBy(asc(weeklySchedule.weekday));
}

export async function findRules(tx: Tx) {
  const [row] = await queries(tx).select().from(bookingRules).where(eq(bookingRules.id, 1));
  return row;
}

// Blocks that touch the time range [from, to).
export function findBlocks(tx: Tx, from: Date, to: Date) {
  return queries(tx)
    .select({ startsAt: blocks.startsAt, endsAt: blocks.endsAt })
    .from(blocks)
    .where(and(lt(blocks.startsAt, to), gt(blocks.endsAt, from)))
    .orderBy(asc(blocks.startsAt));
}
