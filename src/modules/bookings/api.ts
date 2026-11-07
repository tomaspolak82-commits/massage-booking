import "server-only";
import { recordAudit } from "@/modules/audit";
import { requireOwner } from "@/modules/auth";
import { getActiveService } from "@/modules/services";
import { fail, ok, type Result } from "@/shared/result";
import {
  type BookingError,
  type BookingListItem,
  type BookingStatus,
  type BookingSummary,
  type ConfirmError,
  CreateBookingInput,
} from "./contracts";
import { confirmPending, findByFormToken, findStatus, insertPending, listAll, withTransaction } from "./db/repository";
import { pragueDate, pragueToUtc } from "./domain/prague-time";
import { isOffered, offeredDays, offeredTimes } from "./domain/requested-time";

const MINUTE_MS = 60_000;

// Days and times the client may request in phase 2 (no availability check, see domain/requested-time.ts).
export function requestableTimes(now: Date): { days: string[]; times: string[] } {
  return { days: offeredDays(pragueDate(now)), times: offeredTimes() };
}

// Client creates a booking; it waits for the owner's confirmation (spec F-6, L-1).
export async function createBooking(input: unknown, now: Date): Promise<Result<BookingSummary, BookingError>> {
  const parsed = CreateBookingInput.safeParse(input);
  if (!parsed.success) return fail("INVALID_INPUT");
  const { serviceId, date, time, name, phone, formToken } = parsed.data;
  if (!isOffered(date, time, pragueDate(now))) return fail("TIME_NOT_OFFERED");

  return withTransaction(async (tx): Promise<Result<BookingSummary, BookingError>> => {
    const service = await getActiveService(tx, serviceId);
    if (!service.ok) return fail(service.error);
    const summary = (row: { id: string; startsAt: Date; customerName: string; customerPhone: string; status: string }) =>
      ok({ ...row, serviceName: service.data.name, status: row.status as BookingStatus });

    const earlier = await findByFormToken(tx, formToken);
    if (earlier) return summary(earlier);

    const startsAt = pragueToUtc(date, time);
    const endsAt = new Date(startsAt.getTime() + service.data.durationMinutes * MINUTE_MS);
    const saved = await insertPending(tx, { serviceId, startsAt, endsAt, customerName: name, customerPhone: phone, formToken });
    // The same form saved by a parallel request meanwhile: answer with that booking, write nothing new.
    if (!saved) {
      const parallel = await findByFormToken(tx, formToken);
      if (parallel) return summary(parallel);
      throw new Error("booking with this form token disappeared");
    }

    await recordAudit(tx, {
      action: "booking.created",
      actor: "client",
      entityId: saved.id,
      before: null,
      after: { status: saved.status, serviceId, startsAt: startsAt.toISOString(), customerName: saved.customerName },
    });
    return summary(saved);
  });
}

// Owner sees the bookings (spec M-2/AK1, phase 2: a bare list). The login is checked here, on the server (Z-2).
export async function listBookings(sessionToken: string | undefined): Promise<Result<BookingListItem[], "NOT_LOGGED_IN">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const rows = await listAll();
  return ok(rows.map((row) => ({ ...row, status: row.status as BookingStatus })));
}

// Owner confirms a pending booking (spec M-3/AK1, M-3/AK4, L-1/AK2). Two confirmations at the same time:
// the second waits for the first row lock, then finds the booking no longer pending and writes nothing.
export async function confirmBooking(sessionToken: string | undefined, bookingId: string): Promise<Result<null, ConfirmError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!/^[0-9a-f-]{36}$/i.test(bookingId)) return fail("BOOKING_NOT_FOUND");

  return withTransaction(async (tx): Promise<Result<null, ConfirmError>> => {
    const confirmed = await confirmPending(tx, bookingId);
    if (!confirmed) return fail((await findStatus(tx, bookingId)) ? "NOT_PENDING" : "BOOKING_NOT_FOUND");
    await recordAudit(tx, {
      action: "booking.confirmed",
      actor: "owner",
      entityId: bookingId,
      before: { status: "pending" },
      after: { status: "confirmed" },
    });
    return ok(null);
  });
}
