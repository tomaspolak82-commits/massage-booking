import "server-only";
import { z } from "zod";
import type { Tx } from "@/db/transaction";
import { recordAudit } from "@/modules/audit";
import { requireOwner } from "@/modules/auth";
import { ClientChoice, clientExists, createClient, matchingClients } from "@/modules/clients";
import { admitSubmission, checkSolution, recordSubmission } from "@/modules/protection";
import { getActiveService } from "@/modules/services";
import {
  type AvailabilitySettings,
  removeBlock as deleteBlock,
  getAvailabilitySettings,
  listBlocks,
  listStoredBlocks,
  addBlock as saveBlock,
  replaceSchedule,
  scheduleHours,
  type SettingsError,
} from "@/modules/settings";
import { fail, ok, type Result } from "@/shared/result";
import {
  type AddBlockError,
  type AssignError,
  BlockInput,
  type BlockOutcome,
  type BookingError,
  type OwnerBooking,
  type OwnerOverview,
  type BookingOptions,
  BookingLocation,
  type BookingStatus,
  type BookingSummary,
  type CancelError,
  CancelledBy,
  CancelRangeInput,
  type CancelRangeError,
  type CancelRangeOutcome,
  type DeleteRangeOutcome,
  type DeleteError,
  type DeleteOutcome,
  ClientAddress,
  type ConfirmError,
  CreateBookingInput,
  ManualBookingInput,
  type ManualBookingError,
  type ManualSaveOutcome,
  type OwnerBlock,
  type OwnerBookingDetail,
  OwnerBookingInput,
  type OwnerSaveOutcome,
  type RemoveBlockError,
  type ScheduleOutcome,
  type UpdateError,
} from "./contracts";
import {
  cancel,
  confirmPending,
  countFutureByPhone,
  deleteRow,
  findByFormToken,
  findClientsWithBookings,
  findDetail,
  findNames,
  findOccupying,
  findState,
  insertByOwner,
  insertPending,
  listCovered,
  listNotEnded,
  listPending,
  listStartingIn,
  listTouching,
  listByClient,
  lockBookingWrites,
  setClient,
  updateDetails,
  withTransaction,
} from "./db/repository";
import {
  bookableDays,
  checkOwnerStart,
  checkStart,
  type DayInput,
  freeStarts,
  insideHours,
  type HardStartError,
  type Location,
  type Violation,
} from "./domain/availability";
import { addDays, overviewDays } from "./domain/calendar";
import { normalizePhone, phoneLimitReached } from "./domain/phone";
import { blockRange, pragueDate, pragueToUtc } from "./domain/prague-time";

const DAY_MS = 86_400_000;

// Everything the rules need for one day. Bookings and blocks are read for the day before and after as well,
// which covers any pause (at most 60 minutes, R-02) around the day's first and last massage.
// An edited booking does not occupy its own time (M-3/AK9): `exceptId` leaves it out.
async function dayInput(
  tx: Tx,
  settings: AvailabilitySettings,
  date: string,
  durationMinutes: number,
  location: Location,
  now: Date,
  exceptId?: string,
): Promise<DayInput> {
  const from = new Date(pragueToUtc(date, "00:00").getTime() - DAY_MS);
  const to = new Date(from.getTime() + 3 * DAY_MS);
  const bookings = (await findOccupying(tx, from, to)).filter((booking) => booking.id !== exceptId);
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
      // No personal data of the client: the audit list takes the name from the booking (L-1, M-11/AK2).
      after: { status: saved.status, serviceId, startsAt: startsAt.toISOString(), location },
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
  return checkFields(CreateBookingInput.safeParse(input));
}

type FieldError = "INVALID_INPUT" | "INVALID_LOCATION" | "INVALID_PHONE" | "INVALID_ADDRESS";
type SentFields = { location: Location; phone: string; address?: unknown; note?: string | null };

// The same checks of the fields for the client and the owner (M-4/AK1: R-08, R-09).
function checkFields<T extends SentFields>(
  parsed: z.ZodSafeParseResult<T>,
): Result<Omit<T, "address" | "note"> & { address: string | null; note: string | null }, FieldError> {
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
  return ok({ ...rest, phone: normalizePhone(phone), address: customerAddress, note: note ? note : null } as Omit<T, "address" | "note"> & {
    address: string | null;
    note: string | null;
  });
}

// Fingerprint of a change that needs the owner's confirmation (plan phase 6, T3): the operation, the values the
// rules depend on, the version and the warnings. Any difference between the two sendings means asking again.
function fingerprint(parts: Record<string, unknown>): string {
  return JSON.stringify(parts);
}

type OwnerStart = { status: "allowed"; startsAt: Date; endsAt: Date } | { status: "ask"; violations: Violation[]; fingerprint: string };

// The rules for an owner's time (R-07): overlap and a time that does not exist once are refused, other broken rules
// pass only when `confirm` is the fingerprint of this very operation with these very warnings (T3, R-07/AK3).
function ownerStart(day: DayInput, time: string, confirm: unknown, operation: Record<string, unknown>): Result<OwnerStart, HardStartError> {
  const start = checkOwnerStart(day, time);
  if (!start.ok) return fail(start.error);
  const { violations, startsAt, endsAt } = start.data;
  if (violations.length > 0) {
    const expected = fingerprint({ ...operation, violations });
    if (confirm !== expected) return ok({ status: "ask", violations, fingerprint: expected });
  }
  return ok({ status: "allowed", startsAt, endsAt });
}

const sameTime = (a: Date, b: Date) => a.getTime() === b.getTime();

// Owner edits a booking from its detail (spec M-3/AK3). Service, place, day, time and the client's fields can change.
// A new time, service or place goes through the same rules as the owner's own booking (R-07): overlap and a time that
// does not exist once are refused, other broken rules need a confirmation (T3). The booking itself does not count as
// occupying (M-3/AK9). A new service saves a new snapshot, the same one keeps the saved one (R-13, M-3/AK6).
// Saving nothing new writes nothing, not even the audit (M-3/AK6). Personal fields go to the audit by name only,
// never with their values (M-11/AK2). Runs under the availability lock with the version (T1, T11, M-3/AK7, M-3/AK8).
export async function updateBooking(
  sessionToken: string | undefined,
  input: { bookingId: string; version: unknown; confirm?: unknown; fields: unknown },
  clock: () => Date = () => new Date(),
): Promise<Result<OwnerSaveOutcome, UpdateError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!BookingId.safeParse(input.bookingId).success) return fail("BOOKING_NOT_FOUND");
  const version = z.coerce.number().int().min(1).safeParse(input.version);
  if (!version.success) return fail("STALE");
  const checked = checkFields(OwnerBookingInput.safeParse(input.fields));
  if (!checked.ok) return checked;
  const sent = checked.data;
  const bookingId = input.bookingId;

  return withTransaction(async (tx): Promise<Result<OwnerSaveOutcome, UpdateError>> => {
    await lockBookingWrites(tx);
    const current = await findDetail(tx, bookingId);
    if (!current) return fail("BOOKING_NOT_FOUND");
    if (current.status === "cancelled") return fail("ALREADY_CANCELLED");
    if (current.version !== version.data) return fail("STALE");

    let snapshot = {
      serviceId: current.serviceId,
      serviceName: current.serviceName,
      serviceDurationMinutes: current.serviceDurationMinutes,
      servicePriceCzk: current.servicePriceCzk,
    };
    if (sent.serviceId !== current.serviceId) {
      const service = await getActiveService(tx, sent.serviceId);
      if (!service.ok) return fail(service.error);
      snapshot = {
        serviceId: service.data.id,
        serviceName: service.data.name,
        serviceDurationMinutes: service.data.durationMinutes,
        servicePriceCzk: service.data.priceCzk,
      };
    }

    const wantedStart = pragueToUtc(sent.date, sent.time);
    const moved =
      !sameTime(wantedStart, current.startsAt) || snapshot.serviceDurationMinutes !== current.serviceDurationMinutes || sent.location !== current.location;
    let startsAt = current.startsAt;
    let endsAt = current.endsAt;
    if (moved) {
      // Only a new time, length or place is checked: a change of the phone keeps a booking the rules no longer allow.
      const settings = await getAvailabilitySettings(tx);
      if (!settings.ok) return settings;
      const day = await dayInput(tx, settings.data, sent.date, snapshot.serviceDurationMinutes, sent.location, clock(), bookingId);
      const start = ownerStart(day, sent.time, input.confirm, {
        operation: "updateBooking",
        bookingId,
        version: current.version,
        // Every sent value and the service as read now (T3, Codex review of phase 6): any change asks again.
        ...snapshot,
        location: sent.location,
        date: sent.date,
        time: sent.time,
        name: sent.name,
        phone: sent.phone,
        address: sent.address,
        note: sent.note,
      });
      if (!start.ok) return fail(start.error);
      if (start.data.status === "ask") return ok({ status: "needs_confirmation", violations: start.data.violations, fingerprint: start.data.fingerprint });
      startsAt = start.data.startsAt;
      endsAt = start.data.endsAt;
    }

    const next = {
      ...snapshot,
      startsAt,
      endsAt,
      location: sent.location,
      customerName: sent.name,
      customerPhone: sent.phone,
      customerAddress: sent.address,
      note: sent.note,
    };
    const shown = {
      serviceName: [current.serviceName, next.serviceName],
      // With its length and price; the ID keeps a switch to a service of the same name from an empty entry
      // (spec M-3/AK6, Tomáš 2026-11-10, question 83).
      serviceId: [current.serviceId, next.serviceId],
      serviceDurationMinutes: [String(current.serviceDurationMinutes), String(next.serviceDurationMinutes)],
      servicePriceCzk: [String(current.servicePriceCzk), String(next.servicePriceCzk)],
      startsAt: [current.startsAt.toISOString(), next.startsAt.toISOString()],
      location: [current.location, next.location],
    } as const;
    const before: Record<string, string> = {};
    const after: Record<string, string> = {};
    for (const [key, [was, now]] of Object.entries(shown)) {
      if (was !== now) {
        before[key] = was;
        after[key] = now;
      }
    }
    const personal = (["customerName", "customerPhone", "customerAddress", "note"] as const).filter((key) => current[key] !== next[key]);
    if (personal.length > 0) after.changedPersonal = personal.join(",");
    if (Object.keys(after).length === 0) return ok({ status: "saved", changed: false });

    if (!(await updateDetails(tx, bookingId, current.version, next))) return fail("STALE");
    await recordAudit(tx, { action: "booking.updated", actor: "owner", entityId: bookingId, before, after });
    return ok({ status: "saved", changed: true });
  });
}

// The owner writes a booking she agreed with the client, e.g. by phone (spec M-4/AK1, R-07). The fields are checked
// as for the client (R-08, R-09); the time goes through the owner's rules with a confirmation (R-07/AK1 to AK4).
// No ALTCHA, no limit per address (R-18) and no limit per phone (R-06/AK5). It is saved confirmed and marked as the
// owner's (question 70); the audit names the owner and holds no personal data of the client (L-1, question 82).
// The same form sent twice saves one booking (form token, as F-6/AK3). Runs under the availability lock (T1).
// The form sends the client of the card file as the confirmation does (M-6/AK6, plan phase 7, T3). A new card while
// cards with the same phone or name exist saves nothing at first: the form offers them, and only a "new card" sent
// again for the same suggestions (`clientChecked`) makes it. Without a choice nothing is assigned, as before phase 7.
export async function createManualBooking(
  sessionToken: string | undefined,
  input: { confirm?: unknown; fields: unknown; client?: unknown; clientChecked?: unknown },
  clock: () => Date = () => new Date(),
): Promise<Result<ManualSaveOutcome, ManualBookingError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const checked = checkFields(ManualBookingInput.safeParse(input.fields));
  if (!checked.ok) return checked;
  const choice = input.client === undefined ? undefined : ClientChoice.safeParse(input.client);
  if (choice && !choice.success) return fail("CLIENT_NOT_FOUND");
  const { serviceId, location, date, time, name, phone, address, note, formToken } = checked.data;

  return withTransaction(async (tx): Promise<Result<ManualSaveOutcome, ManualBookingError>> => {
    await lockBookingWrites(tx);
    // A second sending of the same form (double click, "Přesto uložit" twice) answers with the booking already saved.
    const earlier = await findByFormToken(tx, formToken);
    if (earlier) return ok({ status: "saved", bookingId: earlier.id });

    const service = await getActiveService(tx, serviceId);
    if (!service.ok) return fail(service.error);
    const settings = await getAvailabilitySettings(tx);
    if (!settings.ok) return settings;
    const day = await dayInput(tx, settings.data, date, service.data.durationMinutes, location, clock());
    // Every sent value and the service as read now (T3, Codex review of phase 6): any change asks again.
    const start = ownerStart(day, time, input.confirm, {
      operation: "createManualBooking",
      formToken,
      serviceId,
      serviceName: service.data.name,
      durationMinutes: service.data.durationMinutes,
      priceCzk: service.data.priceCzk,
      location,
      date,
      time,
      name,
      phone,
      address,
      note,
    });
    if (!start.ok) return fail(start.error);
    if (start.data.status === "ask") return ok({ status: "needs_confirmation", violations: start.data.violations, fingerprint: start.data.fingerprint });
    const { startsAt, endsAt } = start.data;

    // The client of the card file: checked before anything is written, because a refusal does not roll back.
    let clientId: string | undefined;
    if (choice?.data === "new") {
      const matches = await matchingClients(tx, { name, phone });
      if (!matches.ok) return matches;
      const shown = matches.data.join(",");
      if (matches.data.length > 0 && input.clientChecked !== shown) return ok({ status: "needs_client", suggested: matches.data, checked: shown });
      const created = await createClient(tx, { name, phone, address });
      if (!created.ok) return created;
      clientId = created.data;
    } else if (choice) {
      const known = await clientExists(tx, choice.data);
      if (!known.ok) return fail(known.error);
      clientId = choice.data;
    }

    const snapshot = { serviceName: service.data.name, serviceDurationMinutes: service.data.durationMinutes, servicePriceCzk: service.data.priceCzk };
    const client = { customerName: name, customerPhone: phone, customerAddress: address, note };
    const saved = await insertByOwner(tx, { serviceId, ...snapshot, startsAt, endsAt, ...client, location, formToken, clientId });
    if (!saved) throw new Error("booking with this form token appeared despite the write lock");

    const created = { status: "confirmed", source: "owner", serviceId, startsAt: startsAt.toISOString(), location };
    await recordAudit(tx, { action: "booking.created", actor: "owner", entityId: saved.id, before: null, after: clientId ? { ...created, clientId } : created });
    return ok({ status: "saved", bookingId: saved.id });
  });
}

// The owner blocks part of a day or a whole day (spec M-5/AK1, R-14/AK1). A block covering pending or confirmed
// bookings saves nothing at first: the owner sees them (name, time, phone) and confirms with the fingerprint of this
// block and these bookings in their versions (T3); any change between the two sendings asks again. The bookings
// stay as they are. Runs under the availability lock (T1); settings writes the block and its audit (T5).
export async function addBlock(
  sessionToken: string | undefined,
  input: { confirm?: unknown; block: unknown },
): Promise<Result<BlockOutcome, AddBlockError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const parsed = BlockInput.safeParse(input.block);
  if (!parsed.success) return fail("INVALID_INPUT");
  const range = blockRange(parsed.data);
  if (typeof range === "string") return fail(range);
  const { startsAt, endsAt } = range;

  return withTransaction(async (tx): Promise<Result<BlockOutcome, AddBlockError>> => {
    await lockBookingWrites(tx);
    const covered = await listCovered(tx, startsAt, endsAt);
    if (covered.length > 0) {
      const expected = fingerprint({
        operation: "addBlock",
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        bookings: covered.map(({ id, version }) => [id, version]),
      });
      if (input.confirm !== expected) {
        const affected = covered.map(({ id, startsAt, endsAt, customerName, customerPhone }) => ({ id, startsAt, endsAt, customerName, customerPhone }));
        return ok({ status: "needs_confirmation", affected, fingerprint: expected });
      }
    }
    const saved = await saveBlock(tx, { startsAt, endsAt });
    if (!saved.ok) return fail(saved.error);
    return ok({ status: "saved" });
  });
}

// The owner removes a block; its time is offered again (M-5/AK1). Under the availability lock (T1).
export async function removeBlock(sessionToken: string | undefined, blockId: string): Promise<Result<null, RemoveBlockError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!BookingId.safeParse(blockId).success) return fail("BLOCK_NOT_FOUND");
  return withTransaction(async (tx) => {
    await lockBookingWrites(tx);
    return deleteBlock(tx, blockId);
  });
}

// Blocks that have not ended yet, soonest first, for the owner's page of blocks (M-5/AK1).
export async function ownerBlocks(sessionToken: string | undefined, clock: () => Date = () => new Date()): Promise<Result<OwnerBlock[], "NOT_LOGGED_IN">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  return withTransaction((tx) => listStoredBlocks(tx, clock(), NO_END));
}
const NO_END = new Date("9999-12-31T00:00:00Z");

// The owner saves the weekly schedule (spec M-8, M-10/AK1). Pending and confirmed bookings that have not ended yet
// (running ones too, question 80) and would lie wholly or partly outside the new hours or on a closed day make it
// ask first, with the fingerprint of this schedule and these bookings in their versions (T3). After the
// confirmation the schedule is saved and the bookings stay. Runs under the availability lock (T1); settings
// checks and writes the schedule and its audit (T5). Called the same way as the former settings.saveSchedule.
export async function saveSchedule(
  sessionToken: string | undefined,
  input: unknown,
  confirm?: unknown,
  clock: () => Date = () => new Date(),
): Promise<Result<ScheduleOutcome, SettingsError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const hours = scheduleHours(input);
  if (!hours.ok) return hours;

  return withTransaction(async (tx): Promise<Result<ScheduleOutcome, SettingsError>> => {
    await lockBookingWrites(tx);
    const outside = (await listNotEnded(tx, clock())).filter((booking) => !insideHours(booking, hours.data));
    if (outside.length > 0) {
      const expected = fingerprint({ operation: "saveSchedule", schedule: hours.data, bookings: outside.map(({ id, version }) => [id, version]) });
      if (confirm !== expected) {
        const affected = outside.map(({ id, startsAt, endsAt, customerName, customerPhone }) => ({ id, startsAt, endsAt, customerName, customerPhone }));
        return ok({ status: "needs_confirmation", affected, fingerprint: expected });
      }
    }
    return replaceSchedule(tx, input);
  });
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

const BookingId = z.uuid();

// Owner confirms a pending booking (spec M-3/AK1, M-3/AK4, L-1/AK2). Every owner's change of a booking runs under
// the availability lock (plan phase 6, T1), so confirming, cancelling and editing one booking run one after another
// (M-3/AK7). Two confirmations at the same time: the second finds the booking no longer pending and writes nothing.
// From the detail page the version goes along: a booking changed since the page was opened is refused (M-3/AK8).
// The owner's forms always send the client of the card file (spec M-6/AK1, plan phase 7, T3): a new card from the
// booking's contacts or an existing one, set together with the confirmation and named in its audit entry.
// Without a choice the booking is confirmed without a client, as before phase 7; the detail can assign one (M-6/AK6).
// A booking no longer pending is refused before anything is written, so a repeated or parallel confirmation never
// makes a second card nor changes the client (M-6/AK1).
export async function confirmBooking(
  sessionToken: string | undefined,
  bookingId: string,
  version?: number,
  client?: unknown,
): Promise<Result<null, ConfirmError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!BookingId.safeParse(bookingId).success) return fail("BOOKING_NOT_FOUND");
  // A version that is not a whole number from 1 up cannot be any booking's version.
  if (version !== undefined && !(Number.isInteger(version) && version >= 1)) return fail("STALE");
  const choice = client === undefined ? undefined : ClientChoice.safeParse(client);
  if (choice && !choice.success) return fail("CLIENT_NOT_FOUND");

  return withTransaction(async (tx): Promise<Result<null, ConfirmError>> => {
    await lockBookingWrites(tx);
    // Under the lock nothing changes the booking until the transaction ends, so the checks hold for the writes.
    const booking = await findDetail(tx, bookingId);
    if (!booking) return fail("BOOKING_NOT_FOUND");
    if (booking.status !== "pending") return fail("NOT_PENDING");
    if (version !== undefined && booking.version !== version) return fail("STALE");

    let clientId: string | undefined;
    if (choice?.data === "new") {
      const created = await createClient(tx, { name: booking.customerName, phone: booking.customerPhone, address: booking.customerAddress });
      if (!created.ok) return created;
      clientId = created.data;
    } else if (choice) {
      const known = await clientExists(tx, choice.data);
      if (!known.ok) return fail(known.error);
      clientId = choice.data;
    }
    if (!(await confirmPending(tx, bookingId, version, clientId))) throw new Error("pending booking changed despite the write lock");
    // One entry for one change: the confirmation names the chosen client (an ID, no personal data, plan T5).
    await recordAudit(tx, {
      action: "booking.confirmed",
      actor: "owner",
      entityId: bookingId,
      before: { status: "pending" },
      after: clientId ? { status: "confirmed", clientId } : { status: "confirmed" },
    });
    return ok(null);
  });
}

// The owner's detail of one booking (spec M-3). An unknown or malformed ID is BOOKING_NOT_FOUND.
export async function bookingDetail(
  sessionToken: string | undefined,
  bookingId: string,
): Promise<Result<OwnerBookingDetail, "NOT_LOGGED_IN" | "BOOKING_NOT_FOUND">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!BookingId.safeParse(bookingId).success) return fail("BOOKING_NOT_FOUND");
  return withTransaction(async (tx): Promise<Result<OwnerBookingDetail, "BOOKING_NOT_FOUND">> => {
    const row = await findDetail(tx, bookingId);
    if (!row) return fail("BOOKING_NOT_FOUND");
    return ok({
      ...row,
      location: row.location as Location,
      status: row.status as BookingStatus,
      cancelledBy: row.cancelledBy as OwnerBookingDetail["cancelledBy"],
      source: row.source as OwnerBookingDetail["source"],
    });
  });
}

const CancelInput = z.object({ bookingId: z.string(), version: z.coerce.number().int().min(1), cancelledBy: CancelledBy });

// Owner cancels a booking (spec M-3/AK2, M-3/AK5): she says whether it is on the client's wish or her own decision.
// Status, who cancelled and the audit entry are saved in one transaction. The time is offered again, because only
// pending and confirmed bookings occupy time (R-01). A cancelled booking stays cancelled: nothing restores it (plan
// phase 6, question 77). The audit entry has no personal data of the client (M-11/AK2).
export async function cancelBooking(
  sessionToken: string | undefined,
  input: { bookingId: string; version: unknown; cancelledBy: unknown },
): Promise<Result<null, CancelError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!BookingId.safeParse(input.bookingId).success) return fail("BOOKING_NOT_FOUND");
  const parsed = CancelInput.safeParse(input);
  if (!parsed.success) {
    const fields = new Set(parsed.error.issues.map((issue) => issue.path[0]));
    return fail(fields.has("cancelledBy") ? "CANCEL_REASON_MISSING" : "STALE");
  }
  const { bookingId, version, cancelledBy } = parsed.data;

  return withTransaction(async (tx): Promise<Result<null, CancelError>> => {
    await lockBookingWrites(tx);
    const state = await findState(tx, bookingId);
    if (!state) return fail("BOOKING_NOT_FOUND");
    if (state.status === "cancelled") return fail("ALREADY_CANCELLED");
    if (!(await cancel(tx, bookingId, version, cancelledBy))) return fail("STALE");
    await recordAudit(tx, {
      action: "booking.cancelled",
      actor: "owner",
      entityId: bookingId,
      before: { status: state.status },
      after: { status: "cancelled", cancelledBy },
    });
    return ok(null);
  });
}

// Owner deletes a booking for good (spec M-11/AK1), in any state (question 77): a malicious, senseless or test one.
// The first sending deletes nothing and asks (question 73); the second, with the fingerprint of this booking in this
// version, deletes it and writes `booking.deleted` with the date and time only (M-11/AK2) in one transaction: when
// the audit write fails, the booking stays. Its time is offered again. Under the availability lock with the version
// (T1, M-3/AK7, M-3/AK8). A form of the deleted booking sent again is a new submission (M-11/AK3).
export async function deleteBooking(
  sessionToken: string | undefined,
  input: { bookingId: string; version: unknown; confirm?: unknown },
): Promise<Result<DeleteOutcome, DeleteError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!BookingId.safeParse(input.bookingId).success) return fail("BOOKING_NOT_FOUND");
  const version = z.coerce.number().int().min(1).safeParse(input.version);
  if (!version.success) return fail("STALE");
  const bookingId = input.bookingId;

  return withTransaction(async (tx): Promise<Result<DeleteOutcome, DeleteError>> => {
    await lockBookingWrites(tx);
    const state = await findState(tx, bookingId);
    if (!state) return fail("BOOKING_NOT_FOUND");
    if (state.version !== version.data) return fail("STALE");
    const expected = fingerprint({ operation: "deleteBooking", bookingId, version: state.version });
    if (input.confirm !== expected) return ok({ status: "needs_confirmation", fingerprint: expected });

    const deleted = await deleteRow(tx, bookingId, state.version);
    if (!deleted) throw new Error("booking changed despite the write lock");
    await recordAudit(tx, {
      action: "booking.deleted",
      actor: "owner",
      entityId: bookingId,
      before: { status: deleted.status, startsAt: deleted.startsAt.toISOString(), location: deleted.location, serviceName: deleted.serviceName },
      after: null,
    });
    return ok({ status: "deleted" });
  });
}

// Owner cancels every pending and confirmed booking of one day or of several days, e.g. when she is ill (spec M-12).
// The days are whole Prague days, midnight to midnight (R-16). The first sending cancels nothing and lists the
// bookings with a fingerprint of the days and the bookings in their versions (T3); a changed list asks again
// (M-12/AK2). After the confirmation all are cancelled by the owner, each with its own audit entry, in one
// transaction: when one fails, none is cancelled (M-12/AK2). The cancelled ones come back for the owner's calls.
export async function cancelRange(
  sessionToken: string | undefined,
  input: { confirm?: unknown; range: unknown },
): Promise<Result<CancelRangeOutcome, CancelRangeError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const parsed = CancelRangeInput.safeParse(input.range);
  if (!parsed.success) return fail("INVALID_INPUT");
  const first = parsed.data.from;
  const last = parsed.data.to ? parsed.data.to : first;
  if (last < first) return fail("RANGE_ENDS_BEFORE_START");
  const from = pragueToUtc(first, "00:00");
  const to = pragueToUtc(addDays(last, 1), "00:00");

  return withTransaction(async (tx): Promise<Result<CancelRangeOutcome, CancelRangeError>> => {
    await lockBookingWrites(tx);
    const covered = await listCovered(tx, from, to);
    const affected = covered.map(({ id, startsAt, endsAt, customerName, customerPhone }) => ({ id, startsAt, endsAt, customerName, customerPhone }));
    if (covered.length === 0) return ok({ status: "cancelled", cancelled: [] });
    const expected = fingerprint({ operation: "cancelRange", first, last, bookings: covered.map(({ id, version }) => [id, version]) });
    if (input.confirm !== expected) return ok({ status: "needs_confirmation", affected, fingerprint: expected });

    for (const booking of covered) {
      if (!(await cancel(tx, booking.id, booking.version, "owner"))) throw new Error("booking changed despite the write lock");
      await recordAudit(tx, {
        action: "booking.cancelled",
        actor: "owner",
        entityId: booking.id,
        before: { status: booking.status },
        after: { status: "cancelled", cancelledBy: "owner" },
      });
    }
    return ok({ status: "cancelled", cancelled: affected });
  });
}

// Owner deletes for good the cancelled bookings of one day or of several days, e.g. after testing the demo (spec
// M-12/AK3, AK4). Only cancelled ones (questions 109–111): a pending or confirmed booking has to be cancelled first
// (cancelRange), so it is chosen twice; those of the days are only listed, for the warning. A day's bookings are the
// ones starting on it (whole Prague days, R-16). The first sending deletes nothing and lists them with a fingerprint
// of the operation, the days and the bookings in their versions (Codex 2026-11-11); a changed list asks again. After
// the confirmation each is deleted with its own `booking.deleted` (date, time, state, place and service only,
// M-11/AK2) in one transaction: when one fails, none is deleted. The same confirmation sent again finds nothing.
export async function deleteRange(
  sessionToken: string | undefined,
  input: { confirm?: unknown; range: unknown },
): Promise<Result<DeleteRangeOutcome, CancelRangeError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const parsed = CancelRangeInput.safeParse(input.range);
  if (!parsed.success) return fail("INVALID_INPUT");
  const first = parsed.data.from;
  const last = parsed.data.to ? parsed.data.to : first;
  if (last < first) return fail("RANGE_ENDS_BEFORE_START");
  const from = pragueToUtc(first, "00:00");
  const to = pragueToUtc(addDays(last, 1), "00:00");

  return withTransaction(async (tx): Promise<Result<DeleteRangeOutcome, CancelRangeError>> => {
    await lockBookingWrites(tx);
    const starting = await listStartingIn(tx, from, to);
    const shown = ({ id, startsAt, endsAt, customerName, customerPhone }: (typeof starting)[number]) => ({ id, startsAt, endsAt, customerName, customerPhone });
    const cancelled = starting.filter((booking) => booking.status === "cancelled");
    const notCancelled = starting.filter((booking) => booking.status !== "cancelled").map(shown);
    const affected = cancelled.map(shown);
    if (cancelled.length === 0) return ok({ status: "deleted", deleted: [], notCancelled });
    const expected = fingerprint({ operation: "deleteRange", first, last, bookings: cancelled.map(({ id, version }) => [id, version]) });
    if (input.confirm !== expected) return ok({ status: "needs_confirmation", affected, notCancelled, fingerprint: expected });

    for (const booking of cancelled) {
      const deleted = await deleteRow(tx, booking.id, booking.version);
      if (!deleted) throw new Error("booking changed despite the write lock");
      await recordAudit(tx, {
        action: "booking.deleted",
        actor: "owner",
        entityId: booking.id,
        before: { status: deleted.status, startsAt: deleted.startsAt.toISOString(), location: deleted.location, serviceName: deleted.serviceName },
        after: null,
      });
    }
    return ok({ status: "deleted", deleted: affected, notCancelled });
  });
}

// Names of bookings for the owner's audit list (spec M-9, L-1): the audit keeps no personal data, so the list takes
// the name from the booking while it exists (question 82). IDs that are not bookings are left out; at most one page.
export async function bookingNames(
  sessionToken: string | undefined,
  ids: string[],
): Promise<Result<Record<string, string>, "NOT_LOGGED_IN">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const valid = [...new Set(ids)].filter((id) => BookingId.safeParse(id).success).slice(0, 100);
  if (valid.length === 0) return ok({});
  const rows = await withTransaction((tx) => findNames(tx, valid));
  return ok(Object.fromEntries(rows.map((row) => [row.id, row.customerName])));
}

const AssignInput = z.object({ bookingId: z.string(), version: z.coerce.number().int().min(1) });

// The owner assigns or changes the client of a confirmed booking from its detail (spec M-6/AK6): a booking confirmed
// before phase 7 has none, and a wrong choice can be corrected. Pending bookings get their client when confirmed,
// cancelled ones keep theirs. Only in the version the form showed (M-3/AK8); under the lock two changes run one after
// the other and the second, sent with the old version, is refused. The same client again changes nothing.
export async function assignClient(
  sessionToken: string | undefined,
  input: { bookingId: string; version: unknown; client: unknown },
): Promise<Result<null, AssignError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!BookingId.safeParse(input.bookingId).success) return fail("BOOKING_NOT_FOUND");
  const parsed = AssignInput.safeParse(input);
  if (!parsed.success) return fail("STALE");
  const choice = ClientChoice.safeParse(input.client);
  if (!choice.success) return fail("CLIENT_NOT_FOUND");
  const { bookingId, version } = parsed.data;

  return withTransaction(async (tx): Promise<Result<null, AssignError>> => {
    await lockBookingWrites(tx);
    const booking = await findDetail(tx, bookingId);
    if (!booking) return fail("BOOKING_NOT_FOUND");
    if (booking.status !== "confirmed") return fail("NOT_CONFIRMED");
    if (booking.version !== version) return fail("STALE");
    if (choice.data === booking.clientId) return ok(null);

    let clientId: string;
    if (choice.data === "new") {
      const created = await createClient(tx, { name: booking.customerName, phone: booking.customerPhone, address: booking.customerAddress });
      if (!created.ok) return created;
      clientId = created.data;
    } else {
      const known = await clientExists(tx, choice.data);
      if (!known.ok) return fail(known.error);
      clientId = choice.data;
    }
    if (!(await setClient(tx, bookingId, version, clientId))) throw new Error("confirmed booking changed despite the write lock");
    await recordAudit(tx, {
      action: "booking.client_assigned",
      actor: "owner",
      entityId: bookingId,
      before: booking.clientId ? { clientId: booking.clientId } : null,
      after: { clientId },
    });
    return ok(null);
  });
}

// The booking history on a client's card (spec M-6/AK4): every booking assigned to the client now, all states,
// newest term first. The clients module never reads bookings (A-6); src/app puts the card and this list together.
export async function clientBookings(
  sessionToken: string | undefined,
  clientId: string,
): Promise<Result<OwnerBooking[], "NOT_LOGGED_IN">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!BookingId.safeParse(clientId).success) return ok([]);
  const rows = await withTransaction((tx) => listByClient(tx, clientId));
  return ok(rows.map((row) => ({ ...row, location: row.location as Location, status: row.status as BookingStatus })));
}

// The clients that have any booking assigned, in any state (spec M-6/AK9): src/app marks the others "bez rezervací"
// in the list of the card file. The clients module never reads bookings (A-6).
export async function clientsWithBookings(sessionToken: string | undefined): Promise<Result<string[], "NOT_LOGGED_IN">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  return ok(await withTransaction((tx) => findClientsWithBookings(tx)));
}
