import "server-only";
import type { Tx } from "@/db/transaction";
import { ok, type Result } from "@/shared/result";
import type { AuditEntry } from "./contracts";
import { insertEntry } from "./db/repository";

// Written in the caller's transaction: the change and its audit entry are saved together or not at all
// (docs/architecture.md, principle 5). Called only by api.ts of other modules, which own the transaction.
export async function recordAudit(tx: Tx, entry: AuditEntry): Promise<Result<null, never>> {
  await insertEntry(tx, entry);
  return ok(null);
}
