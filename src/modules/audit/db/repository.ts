import { and, desc, eq, gte, inArray, lt, type SQL, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { queries, type Tx } from "@/db/transaction";
import type { AuditAction, AuditEntry, StoredAuditEntry } from "../contracts";
import { auditLog } from "./schema";

export async function insertEntry(tx: Tx, entry: AuditEntry) {
  await queries(tx).insert(auditLog).values(entry);
}

type ListQuery = { from?: string; to?: string; action?: AuditAction; entityId?: string; entityIds?: string[]; offset: number; limit: number };

// One page of entries, newest first; entries written at the same moment (one transaction, e.g. cancelling days)
// keep a fixed order by id (L-3/AK1, plan phase 6, T8). The days are Prague days, midnight to midnight (R-16).
export async function listEntries(query: ListQuery): Promise<StoredAuditEntry[]> {
  const conditions: SQL[] = [];
  if (query.from) conditions.push(gte(auditLog.occurredAt, sql`(${query.from}::date)::timestamp at time zone 'Europe/Prague'`));
  if (query.to) conditions.push(lt(auditLog.occurredAt, sql`(${query.to}::date + 1)::timestamp at time zone 'Europe/Prague'`));
  if (query.action) conditions.push(eq(auditLog.action, query.action));
  if (query.entityId) conditions.push(eq(auditLog.entityId, query.entityId));
  // An empty list finds nothing (inArray with no values is "false"), not everything.
  if (query.entityIds) conditions.push(inArray(auditLog.entityId, query.entityIds));
  const rows = await getDb()
    .select()
    .from(auditLog)
    .where(and(...conditions))
    .orderBy(desc(auditLog.occurredAt), desc(auditLog.id))
    .limit(query.limit)
    .offset(query.offset);
  return rows.map((row) => ({
    ...row,
    action: row.action as AuditAction,
    actor: row.actor as AuditEntry["actor"],
    before: row.before as AuditEntry["before"],
    after: row.after as AuditEntry["after"],
  }));
}
