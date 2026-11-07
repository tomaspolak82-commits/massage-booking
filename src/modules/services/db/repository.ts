import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { queries, type Tx } from "@/db/transaction";
import { services } from "./schema";

const columns = {
  id: services.id,
  name: services.name,
  description: services.description,
  durationMinutes: services.durationMinutes,
  priceCzk: services.priceCzk,
};

export function findActive() {
  return getDb().select(columns).from(services).where(eq(services.active, true)).orderBy(asc(services.name));
}

export async function findActiveById(tx: Tx, id: string) {
  const rows = await queries(tx)
    .select(columns)
    .from(services)
    .where(and(eq(services.id, id), eq(services.active, true)));
  return rows[0];
}
