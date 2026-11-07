import "server-only";
import type { Tx } from "@/db/transaction";
import { ok, type Result } from "@/shared/result";
import type { AuditEntry } from "./contracts";
import { insertEntry } from "./db/repository";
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
