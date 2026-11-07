import { and, asc, eq, gt, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { inTransaction, queries, type Tx } from "@/db/transaction";
import { bookings } from "./schema";

// The bookings module owns its transactions; other modules (services, audit) join them through their api.ts.
export function withTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return inTransaction(work);
}

// One key for every write that can collide with another booking (one masseuse): two submissions run one after
// the other, so the second one sees the first when it checks the pauses (R-01/AK7, R-01/AK8; plan phase 3, T5).
const BOOKING_WRITE_LOCK = 4_210_001;

export async function lockBookingWrites(tx: Tx) {
  await queries(tx).execute(sql`select pg_advisory_xact_lock(${BOOKING_WRITE_LOCK})`);
}

// Bookings that occupy time (pending and confirmed, R-01) and touch [from, to).
export function findOccupying(tx: Tx, from: Date, to: Date) {
  return queries(tx)
    .select({ startsAt: bookings.startsAt, endsAt: bookings.endsAt, location: bookings.location })
    .from(bookings)
    .where(and(ne(bookings.status, "cancelled"), lt(bookings.startsAt, to), gt(bookings.endsAt, from)));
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
  location: string;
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

// Phase 2 bare list (M-2/AK1), soonest first. Days, weeks and filters are phase 6.
export function listAll() {
  return getDb()
    .select({
      id: bookings.id,
      startsAt: bookings.startsAt,
      customerName: bookings.customerName,
      customerPhone: bookings.customerPhone,
      status: bookings.status,
    })
    .from(bookings)
    .orderBy(asc(bookings.startsAt))
    .limit(500);
}

// The condition on status makes a second, parallel confirmation change nothing (M-3/AK4).
export async function confirmPending(tx: Tx, id: string): Promise<boolean> {
  const rows = await queries(tx)
    .update(bookings)
    .set({ status: "confirmed" })
    .where(and(eq(bookings.id, id), eq(bookings.status, "pending")))
    .returning({ id: bookings.id });
  return rows.length === 1;
}

export async function findStatus(tx: Tx, id: string): Promise<string | undefined> {
  const rows = await queries(tx).select({ status: bookings.status }).from(bookings).where(eq(bookings.id, id));
  return rows[0]?.status;
}
