import { and, asc, count, desc, eq, gt, gte, inArray, isNotNull, lt, ne, sql } from "drizzle-orm";
import { inTransaction, lockAvailabilityWrites, queries, type Tx } from "@/db/transaction";
import { bookings } from "./schema";

// The bookings module owns its transactions; other modules (services, audit) join them through their api.ts.
export function withTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return inTransaction(work);
}

// Two submissions run one after the other, so the second one sees the first when it checks the pauses
// (R-01/AK7, R-01/AK8). The same lock is taken by changes of services, schedule and rules (plan phase 4, T5).
export async function lockBookingWrites(tx: Tx) {
  await lockAvailabilityWrites(tx);
}

// Bookings that occupy time (pending and confirmed, R-01) and touch [from, to).
export function findOccupying(tx: Tx, from: Date, to: Date) {
  return queries(tx)
    .select({ id: bookings.id, startsAt: bookings.startsAt, endsAt: bookings.endsAt, location: bookings.location })
    .from(bookings)
    .where(and(ne(bookings.status, "cancelled"), lt(bookings.startsAt, to), gt(bookings.endsAt, from)));
}

// Pending and confirmed bookings a block over [from, to) would cover, soonest first (R-14/AK1): a cancelled one does
// not count and one ending exactly when the block starts does not touch it. The version goes into the fingerprint.
// The same bookings are cancelled together for days of illness (M-12/AK1).
export function listCovered(tx: Tx, from: Date, to: Date) {
  return queries(tx)
    .select({
      id: bookings.id,
      version: bookings.version,
      status: bookings.status,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      customerName: bookings.customerName,
      customerPhone: bookings.customerPhone,
    })
    .from(bookings)
    .where(and(ne(bookings.status, "cancelled"), lt(bookings.startsAt, to), gt(bookings.endsAt, from)))
    .orderBy(asc(bookings.startsAt), asc(bookings.id));
}

// Every booking that starts in [from, to), in any state, soonest first (M-12/AK3): a day's bookings are the ones that
// start on it, as in the overview, not the ones that touch it. The version goes into the fingerprint.
export function listStartingIn(tx: Tx, from: Date, to: Date) {
  return queries(tx)
    .select({
      id: bookings.id,
      version: bookings.version,
      status: bookings.status,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      customerName: bookings.customerName,
      customerPhone: bookings.customerPhone,
    })
    .from(bookings)
    .where(and(gte(bookings.startsAt, from), lt(bookings.startsAt, to)))
    .orderBy(asc(bookings.startsAt), asc(bookings.id));
}

// Pending and confirmed bookings that have not ended at `now`, running ones too (M-10/AK1, question 80), soonest first.
export function listNotEnded(tx: Tx, now: Date) {
  return queries(tx)
    .select({
      id: bookings.id,
      version: bookings.version,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      customerName: bookings.customerName,
      customerPhone: bookings.customerPhone,
    })
    .from(bookings)
    .where(and(ne(bookings.status, "cancelled"), gt(bookings.endsAt, now)))
    .orderBy(asc(bookings.startsAt), asc(bookings.id));
}

// Future bookings of one phone that occupy time (R-06/AK1): pending or confirmed, starting after `now`, sent through
// the web; bookings the owner wrote do not count, also after she edits them (R-06/AK5, `source` never changes).
// Read under the availability lock, so two submissions for one phone cannot both see room for one more (R-06/AK3).
export async function countFutureByPhone(tx: Tx, phone: string, now: Date): Promise<number> {
  const [row] = await queries(tx)
    .select({ total: count() })
    .from(bookings)
    .where(
      and(eq(bookings.customerPhone, phone), eq(bookings.source, "web"), ne(bookings.status, "cancelled"), gt(bookings.startsAt, now)),
    );
  return row?.total ?? 0;
}

const columns = {
  id: bookings.id,
  serviceName: bookings.serviceName,
  startsAt: bookings.startsAt,
  location: bookings.location,
  customerName: bookings.customerName,
  customerPhone: bookings.customerPhone,
  customerAddress: bookings.customerAddress,
  note: bookings.note,
  status: bookings.status,
};

export async function findByFormToken(tx: Tx, formToken: string) {
  const rows = await queries(tx).select(columns).from(bookings).where(eq(bookings.formToken, formToken));
  return rows[0];
}

type NewBooking = {
  serviceId: string;
  serviceName: string;
  serviceDurationMinutes: number;
  servicePriceCzk: number;
  startsAt: Date;
  endsAt: Date;
  customerName: string;
  customerPhone: string;
  customerAddress: string | null;
  note: string | null;
  location: string;
  formToken: string;
  // The client of the card file, chosen by the owner (M-6/AK6); never set for a booking from the web.
  clientId?: string;
};

// Returns undefined when the same form was saved meanwhile (unique form token).
export async function insertPending(tx: Tx, booking: NewBooking) {
  const rows = await queries(tx)
    .insert(bookings)
    .values({ ...booking, status: "pending", source: "web" })
    .onConflictDoNothing({ target: bookings.formToken })
    .returning(columns);
  return rows[0];
}

// The owner's own booking is confirmed at once (M-4/AK1, question 70) and marked as hers (R-06/AK5).
// Returns undefined when the same form was saved meanwhile (unique form token).
export async function insertByOwner(tx: Tx, booking: NewBooking) {
  const rows = await queries(tx)
    .insert(bookings)
    .values({ ...booking, status: "confirmed", source: "owner" })
    .onConflictDoNothing({ target: bookings.formToken })
    .returning({ id: bookings.id });
  return rows[0];
}

const overviewColumns = {
  id: bookings.id,
  startsAt: bookings.startsAt,
  endsAt: bookings.endsAt,
  serviceName: bookings.serviceName,
  location: bookings.location,
  customerName: bookings.customerName,
  customerPhone: bookings.customerPhone,
  status: bookings.status,
};

// Bookings of every state that touch [from, to), soonest first (M-2/AK3: cancelled ones are shown too).
export function listTouching(tx: Tx, from: Date, to: Date) {
  return queries(tx)
    .select(overviewColumns)
    .from(bookings)
    .where(and(lt(bookings.startsAt, to), gt(bookings.endsAt, from)))
    .orderBy(asc(bookings.startsAt), asc(bookings.id));
}

// Every pending booking, past ones too: nothing cancels them on its own (M-1/AK1, R-17/AK1). Oldest term first.
export function listPending(tx: Tx) {
  return queries(tx)
    .select(overviewColumns)
    .from(bookings)
    .where(eq(bookings.status, "pending"))
    .orderBy(asc(bookings.startsAt), asc(bookings.id));
}

// Every change raises the version, so a form opened before it changes nothing (M-3/AK8, plan phase 6, T11).
const nextVersion = sql`${bookings.version} + 1`;

// The condition on status makes a second, parallel confirmation change nothing (M-3/AK4). With a version (from the
// detail page) a booking changed since the page was opened is not confirmed either. The chosen client of the card
// file is set in the same change (M-6/AK1), so a confirmation raises the version once.
export async function confirmPending(tx: Tx, id: string, version?: number, clientId?: string): Promise<boolean> {
  const sameVersion = version === undefined ? undefined : eq(bookings.version, version);
  const rows = await queries(tx)
    .update(bookings)
    .set({ status: "confirmed", version: nextVersion, ...(clientId === undefined ? {} : { clientId }) })
    .where(and(eq(bookings.id, id), eq(bookings.status, "pending"), sameVersion))
    .returning({ id: bookings.id });
  return rows.length === 1;
}

export async function findState(tx: Tx, id: string): Promise<{ status: string; version: number } | undefined> {
  const rows = await queries(tx).select({ status: bookings.status, version: bookings.version }).from(bookings).where(eq(bookings.id, id));
  return rows[0];
}

// Everything the owner's detail page shows (M-3).
export async function findDetail(tx: Tx, id: string) {
  const rows = await queries(tx)
    .select({
      ...overviewColumns,
      serviceId: bookings.serviceId,
      serviceDurationMinutes: bookings.serviceDurationMinutes,
      servicePriceCzk: bookings.servicePriceCzk,
      customerAddress: bookings.customerAddress,
      note: bookings.note,
      cancelledBy: bookings.cancelledBy,
      source: bookings.source,
      version: bookings.version,
      clientId: bookings.clientId,
    })
    .from(bookings)
    .where(eq(bookings.id, id));
  return rows[0];
}

// Cancels a booking that is not cancelled yet and still has the given version (M-3/AK5, M-3/AK8).
export async function cancel(tx: Tx, id: string, version: number, cancelledBy: "client" | "owner"): Promise<boolean> {
  const rows = await queries(tx)
    .update(bookings)
    .set({ status: "cancelled", cancelledBy, version: nextVersion })
    .where(and(eq(bookings.id, id), ne(bookings.status, "cancelled"), eq(bookings.version, version)))
    .returning({ id: bookings.id });
  return rows.length === 1;
}

// Deletes a booking for good while it still has the given version (M-11/AK1, M-3/AK8). What the audit entry
// keeps of it is returned: no personal data (M-11/AK2).
export async function deleteRow(tx: Tx, id: string, version: number) {
  const rows = await queries(tx)
    .delete(bookings)
    .where(and(eq(bookings.id, id), eq(bookings.version, version)))
    .returning({ status: bookings.status, startsAt: bookings.startsAt, location: bookings.location, serviceName: bookings.serviceName });
  return rows[0];
}

type BookingDetails = {
  serviceId: string;
  serviceName: string;
  serviceDurationMinutes: number;
  servicePriceCzk: number;
  startsAt: Date;
  endsAt: Date;
  location: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string | null;
  note: string | null;
};

// Saves an edit of a booking that still has the given version and is not cancelled (M-3/AK3, M-3/AK8).
export async function updateDetails(tx: Tx, id: string, version: number, details: BookingDetails): Promise<boolean> {
  const rows = await queries(tx)
    .update(bookings)
    .set({ ...details, version: nextVersion })
    .where(and(eq(bookings.id, id), ne(bookings.status, "cancelled"), eq(bookings.version, version)))
    .returning({ id: bookings.id });
  return rows.length === 1;
}

// Names of the given bookings, for the owner's audit list (spec L-1, question 82): a deleted one is missing.
export function findNames(tx: Tx, ids: string[]) {
  return queries(tx).select({ id: bookings.id, customerName: bookings.customerName }).from(bookings).where(inArray(bookings.id, ids));
}

// The owner moves a confirmed booking to another client of the card file (M-6/AK6). Only in the version the form
// showed (M-3/AK8); returns whether it changed.
export async function setClient(tx: Tx, id: string, version: number, clientId: string): Promise<boolean> {
  const rows = await queries(tx)
    .update(bookings)
    .set({ clientId, version: nextVersion })
    .where(and(eq(bookings.id, id), eq(bookings.status, "confirmed"), eq(bookings.version, version)))
    .returning({ id: bookings.id });
  return rows.length === 1;
}

// Every booking of one client of the card file, all states, newest term first (M-6/AK4).
export function listByClient(tx: Tx, clientId: string) {
  return queries(tx)
    .select(overviewColumns)
    .from(bookings)
    .where(eq(bookings.clientId, clientId))
    .orderBy(desc(bookings.startsAt), desc(bookings.id));
}

// The clients of the card file that have any booking (all states), for the mark "bez rezervací" (spec M-6/AK9).
export async function findClientsWithBookings(tx: Tx): Promise<string[]> {
  const rows = await queries(tx).selectDistinct({ clientId: bookings.clientId }).from(bookings).where(isNotNull(bookings.clientId));
  return rows.flatMap((row) => (row.clientId ? [row.clientId] : []));
}
