import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { inTransaction, lockAvailabilityWrites, queries, type Tx } from "@/db/transaction";
import { services } from "./schema";

const columns = {
  id: services.id,
  name: services.name,
  description: services.description,
  durationMinutes: services.durationMinutes,
  priceCzk: services.priceCzk,
};
const managedColumns = { ...columns, active: services.active };

type ServiceValues = { name: string; description: string; durationMinutes: number; priceCzk: number };

// Changes of the catalogue own their transaction (audit joins it) and take the availability lock first:
// a booking never passes against a service that is being changed (plan phase 4, T5).
export function withTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return inTransaction(work);
}

export async function lockServiceWrites(tx: Tx) {
  await lockAvailabilityWrites(tx);
}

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

export function findAll() {
  return getDb().select(managedColumns).from(services).orderBy(asc(services.name));
}

export async function findById(tx: Tx, id: string) {
  const rows = await queries(tx).select(managedColumns).from(services).where(eq(services.id, id));
  return rows[0];
}

export async function insertService(tx: Tx, values: ServiceValues) {
  const rows = await queries(tx).insert(services).values({ ...values, active: true }).returning(managedColumns);
  return rows[0];
}

export async function updateService(tx: Tx, id: string, values: Partial<ServiceValues> & { active?: boolean }) {
  const rows = await queries(tx).update(services).set(values).where(eq(services.id, id)).returning(managedColumns);
  return rows[0];
}

// A service with any booking cannot be deleted (spec R-15). The foreign key from bookings decides, not a query
// here, so even a booking saved a moment ago counts. The delete runs in a savepoint: a refused delete leaves
// the transaction usable. 23503 = foreign_key_violation (PostgreSQL error codes).
export async function deleteService(tx: Tx, id: string): Promise<"deleted" | "in_use" | "missing"> {
  try {
    const rows = await queries(tx).transaction((savepoint) =>
      savepoint.delete(services).where(eq(services.id, id)).returning({ id: services.id }),
    );
    return rows.length === 1 ? "deleted" : "missing";
  } catch (error) {
    if ((error as { cause?: { code?: string } }).cause?.code === "23503") return "in_use";
    throw error;
  }
}
