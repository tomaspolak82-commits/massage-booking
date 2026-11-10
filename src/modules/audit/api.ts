import "server-only";
import { requireOwner } from "@/modules/auth";
import type { Tx } from "@/db/transaction";
import { fail, ok, type Result } from "@/shared/result";
import { AUDIT_PAGE_SIZE, type AuditEntry, AuditFilter, type AuditListError, type AuditPage } from "./contracts";
import { insertEntry, listEntries } from "./db/repository";
import { changedValues } from "./domain/changes";

// Written in the caller's transaction: the change and its audit entry are saved together or not at all
// (docs/architecture.md, principle 5). Called only by api.ts of other modules, which own the transaction.
export async function recordAudit(tx: Tx, entry: AuditEntry): Promise<Result<null, never>> {
  await insertEntry(tx, entry);
  return ok(null);
}

// A change of an existing thing (service, schedule day, rules, contact): the entry keeps only the values that
// changed, and saving without a change writes nothing (spec L-1/AK4). Returns whether an entry was written.
export async function recordChange(
  tx: Tx,
  entry: AuditEntry & { before: Record<string, string>; after: Record<string, string> },
): Promise<Result<boolean, never>> {
  const changed = changedValues(entry.before, entry.after);
  if (!changed) return ok(false);
  await insertEntry(tx, { ...entry, ...changed });
  return ok(true);
}

// The owner's list (spec M-9, L-3/AK1): 50 entries a page, newest first, filtered by Prague days, action and
// booking. One row more than a page is read only to know whether another page follows; never the whole log.
export async function listAudit(sessionToken: string | undefined, filter: unknown): Promise<Result<AuditPage, AuditListError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const parsed = AuditFilter.safeParse(filter);
  if (!parsed.success) return fail("INVALID_INPUT");
  const { from, to, action, entityId, entityIds, page } = parsed.data;
  const rows = await listEntries({
    from: from || undefined,
    to: to || undefined,
    action: action || undefined,
    entityId: entityId || undefined,
    entityIds,
    offset: (page - 1) * AUDIT_PAGE_SIZE,
    limit: AUDIT_PAGE_SIZE + 1,
  });
  return ok({ entries: rows.slice(0, AUDIT_PAGE_SIZE), page, hasNext: rows.length > AUDIT_PAGE_SIZE });
}
