import { queries, type Tx } from "@/db/transaction";
import type { AuditEntry } from "../contracts";
import { auditLog } from "./schema";

export async function insertEntry(tx: Tx, entry: AuditEntry) {
  await queries(tx).insert(auditLog).values(entry);
}
