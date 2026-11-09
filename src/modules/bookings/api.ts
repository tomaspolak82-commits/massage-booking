import "server-only";
import { z } from "zod";
import type { Tx } from "@/db/transaction";
import { recordAudit } from "@/modules/audit";
import { requireOwner } from "@/modules/auth";
import { admitSubmission, checkSolution, recordSubmission } from "@/modules/protection";
import { getActiveService } from "@/modules/services";
import { type AvailabilitySettings, getAvailabilitySettings, listBlocks } from "@/modules/settings";
import { fail, ok, type Result } from "@/shared/result";
import {
  type BookingError,
  type OwnerBooking,
  type OwnerOverview,
  type BookingOptions,
  BookingLocation,
  type BookingStatus,
  type BookingSummary,
  ClientAddress,
  type ConfirmError,
  CreateBookingInput,
} from "./contracts";
import {
  confirmPending,
  countFutureByPhone,
  findByFormToken,
  findOccupying,
  findStatus,
  insertPending,
  listPending,
  listTouching,
  lockBookingWrites,
  withTransaction,
} from "./db/repository";
import { bookableDays, checkStart, type DayInput, freeStarts, type Location } from "./domain/availability";
import { addDays, overviewDays } from "./domain/calendar";
import { normalizePhone, phoneLimitReached } from "./domain/phone";
import { pragueDate, pragueToUtc } from "./domain/prague-time";

const DAY_MS = 86_400_000;

// Everything the rules need for one day. Bookings and blocks are read for the day before and after as well,
// which covers any pause (at most 60 minutes, R-02) around the day's first and last massage.
async function dayInput(tx: Tx, settings: AvailabilitySettings, date: string, durationMinutes: number, location: Location, now: Date): Promise<DayInput> {
  const from = new Date(pragueToUtc(date, "00:00").getTime() - DAY_MS);
  const to = new Date(from.getTime() + 3 * DAY_MS);
  const bookings = await findOccupying(tx, from, to);
  const blocks = await listBlocks(tx, from, to);
  return {
    date,
    schedule: settings.schedule,
    rules: settings.rules,
    durationMinutes,
    location,
    bookings: bookings.map((booking) => ({ ...booking, location: booking.location as Location })),
    blocks: blocks.ok ? blocks.data : [],
    now,
  };
}

const ServiceId = z.uuid();

// What the client can pick (F-3): the days from tomorrow to the furthest day, and the free start times
// of the chosen day for the chosen service at the chosen place (F-2/AK1: the place decides the pauses, R-02).
// An unknown or missing day falls back to the first bookable day.
export async function bookingOptions(
  serviceId: string,
  location: string,
  requestedDate: string | undefined,
  now: Date,
): Promise<Result<BookingOptions, "SERVICE_NOT_FOUND" | "INVALID_LOCATION">> {
  if (!ServiceId.safeParse(serviceId).success) return fail("SERVICE_NOT_FOUND");
  const place = BookingLocation.safeParse(location);
  if (!place.success) return fail("INVALID_LOCATION");
  return withTransaction(async (tx): Promise<Result<BookingOptions, "SERVICE_NOT_FOUND" | "INVALID_LOCATION">> => {
    const service = await getActiveService(tx, serviceId);
    if (!service.ok) return fail(service.error);
    const settings = await getAvailabilitySettings(tx);
    if (!settings.ok) return settings;
    const days = bookableDays(now, settings.data.rules.maxDaysAhead);
    const date = requestedDate !== undefined && days.includes(requestedDate) ? requestedDate : days[0];
    const times = freeStarts(await dayInput(tx, settings.data, date, service.data.durationMinutes, place.data, now));
    return ok({ days, date, times });
  });
}

// Client creates a booking; it waits for the owner's confirmation (spec F-6, L-1). The time must still be free
// under every rule (R-01 to R-05). clock() is read only after the write lock, so waiting for it can never
// let a submission past the cutoff hour (Codex review of the phase 3 plan).
// `guard` is what the protection against robots needs (R-18): the ALTCHA payload from the form and the address
// the request came from. The proof of work is checked before the lock, so the lock is never held for it.
export async function createBooking(
  input: unknown,
  clock: () => Date,
  guard: { altcha: unknown; clientKey: string },
): Promise<Result<BookingSummary, BookingError>> {
  const checked = checkBookingInput(input);
  if (!checked.ok) return checked;
  const { serviceId, location, date, time, name, phone, address, note, formToken } = checked.data;
  const solution = await checkSolution(guard.altcha);

  return withTransaction(async (tx): Promise<Result<BookingSummary, BookingError>> => {
    // Submissions run one after another from here on (R-01/AK7, R-01/AK8).
    await lockBookingWrites(tx);
    const summary = (row: SavedRow) => ok({ ...row, location: row.location as Location, status: row.status as BookingStatus });

    // The same form sent again (double click, resend after an outage) answers with the booking already saved,
    // before the service and the time are checked: that booking itself now occupies the time (F-6/AK3), and the
    // owner may have edited or deactivated the service meanwhile (R-15/AK3).
    // No ALTCHA check for it: the solution may be spent or expired by then, and only the sender knows the random
    // form token (R-11/AK2, plan phase 5, T7).
    const earlier = await findByFormToken(tx, formToken);
    if (earlier) return summary(earlier);

    const now = clock();
    if (!solution.ok) return fail(solution.error);
    const admitted = await admitSubmission(tx, solution.data, guard.clientKey, now);
    if (!admitted.ok) return fail(admitted.error);

    const service = await getActiveService(tx, serviceId);
    if (!service.ok) return fail(service.error);

    const settings = await getAvailabilitySettings(tx);
    if (!settings.ok) return settings;
    // The pauses are counted for the place that was sent, not for the one the offer was shown for (F-2/AK2).
    const start = checkStart(await dayInput(tx, settings.data, date, service.data.durationMinutes, location, now), time);
    if (!start.ok) return fail(start.error);
    const { startsAt, endsAt } = start.data;

    // Counted under the lock taken above, with the limit as it is now (R-06/AK3, R-06/AK4).
    if (phoneLimitReached(await countFutureByPhone(tx, phone, now), settings.data.rules.maxBookingsPerPhone)) return fail("PHONE_LIMIT");

    const snapshot = { serviceName: service.data.name, serviceDurationMinutes: service.data.durationMinutes, servicePriceCzk: service.data.priceCzk };
    const client = { customerName: name, customerPhone: phone, customerAddress: address, note };
    const saved = await insertPending(tx, { serviceId, ...snapshot, startsAt, endsAt, ...client, location, formToken });
    if (!saved) throw new Error("booking with this form token appeared despite the write lock");
    // The saved booking counts for the address; the solution was spent by admitSubmission above (R-18/AK2, AK3).
    await recordSubmission(tx, guard.clientKey, now);

    await recordAudit(tx, {
      action: "booking.created",
      actor: "client",
      entityId: saved.id,
      before: null,
      after: { status: saved.status, serviceId, startsAt: startsAt.toISOString(), location, customerName: saved.customerName },
    });
    return summary(saved);
  });
}

type SavedRow = {
  id: string;
  serviceName: string;
  startsAt: Date;
  location: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string | null;
  note: string | null;
  status: string;
};

type CheckedInput = {
  serviceId: string;
  location: Location;
  date: string;
  time: string;
  name: string;
  phone: string;
  address: string | null;
  note: string | null;
  formToken: string;
};

// The form as the booking stores it, or the code of the first rule it breaks: the place (F-2/AK2), the phone (R-08),
// the address (R-09), other fields. The phone gets one spelling (R-06/AK2); the address only for the client's place,
// for the studio it is dropped even when sent (F-4/AK1); an empty note is no note.
function checkBookingInput(input: unknown): Result<CheckedInput, BookingError> {
  const parsed = CreateBookingInput.safeParse(input);
  if (!parsed.success) {
    const fields = new Set(parsed.error.issues.map((issue) => issue.path[0]));
    if (fields.has("location")) return fail("INVALID_LOCATION");
    if (fields.has("phone")) return fail("INVALID_PHONE");
    return fail("INVALID_INPUT");
  }
  const { address, note, phone, ...rest } = parsed.data;
  let customerAddress: string | null = null;
  if (rest.location === "client_home") {
    const checked = ClientAddress.safeParse(address);
    if (!checked.success) return fail("INVALID_ADDRESS");
    customerAddress = checked.data;
  }
  return ok({ ...rest, phone: normalizePhone(phone), address: customerAddress, note: note ? note : null });
}

const OverviewQuery = z.object({ view: z.enum(["day", "week"]).catch("week"), date: z.iso.date().optional().catch(undefined) });

// The owner's overview (spec M-1/AK1, M-2/AK3, R-17/AK1): the pending bar and one day or week. The login is checked
// here, on the server (Z-2). An unknown view means the week, an unknown or missing day means today in Prague.
export async function ownerOverview(
  sessionToken: string | undefined,
  query: { view?: string; date?: string },
  clock: () => Date = () => new Date(),
): Promise<Result<OwnerOverview, "NOT_LOGGED_IN">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const { view, date } = OverviewQuery.parse(query);
  const days = overviewDays(date ?? pragueDate(clock()), view);
  const first = days[0];
  const last = days[days.length - 1];
  // Midnight to midnight in Prague, so a day of 23 or 25 hours (clock change) is covered whole (R-16).
  const from = pragueToUtc(first, "00:00");
  const to = pragueToUtc(addDays(last, 1), "00:00");
  const step = days.length;

  return withTransaction(async (tx) => {
    const booking = (row: Awaited<ReturnType<typeof listPending>>[number]): OwnerBooking => ({
      ...row,
      location: row.location as Location,
      status: row.status as BookingStatus,
    });
    const pending = (await listPending(tx)).map(booking);
    const bookings = (await listTouching(tx, from, to)).map(booking);
    const blocks = await listBlocks(tx, from, to);
    return ok({
      view,
      days,
      previous: addDays(first, -step),
      next: addDays(first, step),
      pending,
      bookings,
      blocks: blocks.ok ? blocks.data : [],
    });
  });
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
