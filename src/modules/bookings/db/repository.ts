import { eq } from "drizzle-orm";
import { inTransaction, queries, type Tx } from "@/db/transaction";
import { bookings } from "./schema";

// The bookings module owns its transactions; other modules (services, audit) join them through their api.ts.
export function withTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return inTransaction(work);
}

const columns = {
  id: bookings.id,
  serviceId: bookings.serviceId,
  startsAt: bookings.startsAt,
  customerName: bookings.customerName,
  customerPhone: bookings.customerPhone,
  status: bookings.status,
};

export async function findByFormToken(tx: Tx, formToken: string) {
  const rows = await queries(tx).select(columns).from(bookings).where(eq(bookings.formToken, formToken));
  return rows[0];
}

type NewBooking = {
  serviceId: string;
  startsAt: Date;
  endsAt: Date;
  customerName: string;
  customerPhone: string;
  formToken: string;
};

// Returns undefined when the same form was saved meanwhile (unique form token).
export async function insertPending(tx: Tx, booking: NewBooking) {
  const rows = await queries(tx)
    .insert(bookings)
    .values({ ...booking, status: "pending" })
    .onConflictDoNothing({ target: bookings.formToken })
    .returning(columns);
  return rows[0];
}
