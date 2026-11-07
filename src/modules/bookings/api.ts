import "server-only";
import { recordAudit } from "@/modules/audit";
import { getActiveService } from "@/modules/services";
import { fail, ok, type Result } from "@/shared/result";
import { type BookingError, type BookingStatus, type BookingSummary, CreateBookingInput } from "./contracts";
import { findByFormToken, insertPending, withTransaction } from "./db/repository";
import { pragueDate, pragueToUtc } from "./domain/prague-time";
import { isOffered } from "./domain/requested-time";

const MINUTE_MS = 60_000;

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
