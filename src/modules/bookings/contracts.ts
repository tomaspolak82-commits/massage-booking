import { z } from "zod";

// Where the massage takes place (F-2): at our place or at the client's. No default: the client must choose.
export const BookingLocation = z.enum(["studio", "client_home"]);

// Czech phone number: optional +420, then nine digits, the first not 0, spaces allowed between the groups (R-08).
// The same rule as the owner's contact phone (settings, M-8/AK4); the database checks the stored form.
const CzechPhone = z.string().trim().regex(/^(\+420 ?)?[1-9][0-9]{2} ?[0-9]{3} ?[0-9]{3}$/);

// Address for a massage at the client's place (R-09/AK1); for the studio it is ignored, not checked (F-4/AK1).
export const ClientAddress = z.string().trim().min(5).max(200);

// Input of the client booking form (spec F-1 to F-6). An empty note means no note.
export const CreateBookingInput = z.object({
  serviceId: z.uuid(),
  location: BookingLocation,
  date: z.iso.date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  name: z.string().trim().min(1).max(100),
  phone: CzechPhone,
  address: z.unknown().optional(),
  note: z.string().trim().max(500).nullish(),
  formToken: z.uuid(),
});

// Rule codes come from domain/availability.ts (one code per rule that can fail, docs/architecture.md).
export type BookingError =
  | "INVALID_INPUT"
  | "INVALID_LOCATION" // no place chosen or an unknown one (F-2/AK2)
  | "INVALID_PHONE" // not a Czech phone number (R-08)
  | "INVALID_ADDRESS" // at the client's place without a usable address (R-09)
  | "SERVICE_NOT_FOUND"
  | "BOOKING_CLOSED"
  | "TOO_FAR_AHEAD"
  | "DAY_CLOSED"
  | "OUTSIDE_HOURS"
  | "NOT_ON_GRID"
  | "TIME_NOT_OFFERED"
  | "SLOT_TAKEN"
  | "PHONE_LIMIT" // this phone already has the most future bookings allowed through the web (R-06)
  // protection against robots (R-18), codes of the protection module
  | "BOT_CHECK_FAILED"
  | "BOT_CHECK_USED"
  | "IP_LIMIT"
  | "PROTECTION_UNAVAILABLE";

// What the client can pick (F-3): bookable days, the chosen day and its free start times (Prague "HH:MM").
export type BookingOptions = { days: string[]; date: string; times: string[] };

export type BookingStatus = "pending" | "confirmed" | "cancelled";

// Summary shown to the client after saving (F-6/AK2); times are instants, src/app shows them in Prague time.
// The service name is the one saved with the booking (R-13), also when the same form is sent again later.
export type BookingSummary = {
  id: string;
  serviceName: string;
  startsAt: Date;
  location: "studio" | "client_home";
  customerName: string;
  customerPhone: string;
  customerAddress: string | null;
  note: string | null;
  status: BookingStatus;
};

// One booking in the owner's overview (M-1, M-2). The service name is the one saved with the booking (R-13).
export type OwnerBooking = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  serviceName: string;
  location: "studio" | "client_home";
  customerName: string;
  customerPhone: string;
  status: BookingStatus;
};

// The owner's overview (M-1/AK1, M-2/AK3): every pending booking whatever the shown days, and the bookings
// of all states and the blocks of the shown day or week. Days are Prague calendar days "YYYY-MM-DD".
export type OwnerOverview = {
  view: "day" | "week";
  days: string[];
  previous: string;
  next: string;
  pending: OwnerBooking[];
  bookings: OwnerBooking[];
  blocks: { startsAt: Date; endsAt: Date }[];
};

// The owner's booking or edit (M-3/AK3, M-4/AK1): the client's fields without the form token, a time on 5 minutes.
export const OwnerBookingInput = CreateBookingInput.omit({ formToken: true }).extend({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5][05]$/),
});

// A block from the owner's page (spec M-5/AK1): a whole day, or from and to on one day, times on 5 minutes.
const FiveMinutes = z.string().regex(/^([01]\d|2[0-3]):[0-5][05]$/);
export const BlockInput = z.discriminatedUnion("wholeDay", [
  z.object({ date: z.iso.date(), wholeDay: z.literal(true) }),
  z.object({ date: z.iso.date(), wholeDay: z.literal(false), from: FiveMinutes, to: FiveMinutes }),
]);

// A pending or confirmed booking a new block covers (R-14/AK1): the owner sees name, time and phone.
export type AffectedBooking = { id: string; startsAt: Date; endsAt: Date; customerName: string; customerPhone: string };

export type BlockOutcome = { status: "saved" } | { status: "needs_confirmation"; affected: AffectedBooking[]; fingerprint: string };

export type AddBlockError =
  | "NOT_LOGGED_IN"
  | "INVALID_INPUT"
  | "TIME_NOT_OFFERED" // a time skipped or repeated on a day of a clock change (R-16/AK4)
  | "BLOCK_ENDS_BEFORE_START"; // M-5/AK2

export type RemoveBlockError = "NOT_LOGGED_IN" | "BLOCK_NOT_FOUND";

// Saving the schedule (M-8, M-10/AK1): saved is null, as it always was (phase 4); bookings that would lie outside
// the new hours make it ask first, with the same list as a block (R-14/AK1).
export type ScheduleOutcome = null | { status: "needs_confirmation"; affected: AffectedBooking[]; fingerprint: string };

// A block on the owner's page: what it covers, to show and to remove it (M-5/AK1).
export type OwnerBlock = { id: string; startsAt: Date; endsAt: Date };

// The owner's own booking (M-4/AK1): the edit's fields plus a form token, so sending the form twice saves one booking.
export const ManualBookingInput = OwnerBookingInput.extend({ formToken: z.uuid() });

// Rules the owner may break after a warning (R-07/AK1); the same list as domain/availability.ts (Violation).
export type OwnerViolation = "BOOKING_CLOSED" | "TOO_FAR_AHEAD" | "DAY_CLOSED" | "OUTSIDE_HOURS" | "NOT_ON_GRID" | "PAUSE";

// First sending of a change that breaks a rule saves nothing and returns the warnings with a fingerprint of the
// operation, the sent values and the warnings; sending it again with the same fingerprint saves it (plan phase 6, T3).
// The fingerprint is no secret: a forged one only makes the server ask again.
export type OwnerSaveOutcome =
  | { status: "saved"; changed: boolean }
  | { status: "needs_confirmation"; violations: OwnerViolation[]; fingerprint: string };

// A saved owner's booking returns its ID, so the page can open its detail (M-4/AK1).
export type ManualSaveOutcome =
  | { status: "saved"; bookingId: string }
  // A new card while cards with the same phone or name exist: nothing saved, the form offers them (M-6/AK6).
  | { status: "needs_client"; suggested: string[]; checked: string }
  | { status: "needs_confirmation"; violations: OwnerViolation[]; fingerprint: string };

export type ManualBookingError =
  | "NOT_LOGGED_IN"
  | "INVALID_INPUT"
  | "INVALID_LOCATION"
  | "INVALID_PHONE"
  | "INVALID_ADDRESS"
  | "SERVICE_NOT_FOUND"
  | "SLOT_TAKEN" // overlaps another booking or a block, never allowed (R-07/AK2)
  | "TIME_NOT_OFFERED" // does not exist once in Prague (R-07/AK4)
  | "OUTSIDE_HOURS" // not a time of the day at all
  | "CLIENT_NOT_FOUND"; // the chosen client of the card file does not exist (M-6/AK6)

export type UpdateError =
  | "NOT_LOGGED_IN"
  | "BOOKING_NOT_FOUND"
  | "INVALID_INPUT"
  | "INVALID_LOCATION"
  | "INVALID_PHONE"
  | "INVALID_ADDRESS"
  | "SERVICE_NOT_FOUND"
  | "ALREADY_CANCELLED" // a cancelled booking cannot be edited (M-3/AK5)
  | "STALE"
  | "SLOT_TAKEN" // overlaps another booking or a block, never allowed (R-07/AK2)
  | "TIME_NOT_OFFERED" // does not exist once in Prague (R-07/AK4)
  | "OUTSIDE_HOURS"; // not a time of the day at all

// Who cancelled (spec Pojmy, M-3/AK5): on the client's wish, or the owner herself.
export const CancelledBy = z.enum(["client", "owner"]);

// Everything the owner's detail page shows (M-3). `version` goes along with every form of the page (M-3/AK8).
export type OwnerBookingDetail = OwnerBooking & {
  serviceId: string;
  serviceDurationMinutes: number;
  servicePriceCzk: number;
  customerAddress: string | null;
  note: string | null;
  cancelledBy: "client" | "owner" | null;
  source: "web" | "owner";
  version: number;
  // The client of the card file (M-6/AK1, AK6); null before the owner assigns one.
  clientId: string | null;
};

// Deleting a booking for good (M-11/AK1) asks first: the first sending deletes nothing and returns the fingerprint
// of this booking in this version; sending it back deletes it (plan phase 6, question 73, T3).
export type DeleteOutcome = { status: "deleted" } | { status: "needs_confirmation"; fingerprint: string };

export type DeleteError = "NOT_LOGGED_IN" | "BOOKING_NOT_FOUND" | "STALE";

// Days of illness (M-12/AK1): one Prague day, or from and to; "to" left empty means the same day.
export const CancelRangeInput = z.object({ from: z.iso.date(), to: z.union([z.iso.date(), z.literal("")]).optional() });

// Cancelling every pending and confirmed booking of the chosen days (M-12/AK1, AK2): the first sending lists them
// with a fingerprint of the days and the bookings in their versions; sending it back cancels them all and returns
// them, so the owner can call the clients. With no booking on the days there is nothing to ask.
export type CancelRangeOutcome =
  | { status: "cancelled"; cancelled: AffectedBooking[] }
  | { status: "needs_confirmation"; affected: AffectedBooking[]; fingerprint: string };

export type CancelRangeError = "NOT_LOGGED_IN" | "INVALID_INPUT" | "RANGE_ENDS_BEFORE_START";

// Deleting the cancelled bookings of the chosen days for good (M-12/AK3, AK4; Tomáš 2026-11-11, questions 109–111).
// Only cancelled ones: a pending or confirmed booking has to be cancelled first, so the owner chooses it twice. The
// first sending deletes nothing and lists them with a fingerprint of the operation, the days and their versions.
// Both answers also list the bookings of the days that are not cancelled, for the warning that they stay.
export type DeleteRangeOutcome =
  | { status: "deleted"; deleted: AffectedBooking[]; notCancelled: AffectedBooking[] }
  | { status: "needs_confirmation"; affected: AffectedBooking[]; notCancelled: AffectedBooking[]; fingerprint: string };

export type ConfirmError =
  | "NOT_LOGGED_IN"
  | "BOOKING_NOT_FOUND"
  | "NOT_PENDING"
  | "STALE" // the booking changed since the detail page was opened (M-3/AK8)
  | "CLIENT_NOT_FOUND"; // the chosen client of the card file does not exist (M-6/AK1)

export type CancelError =
  | "NOT_LOGGED_IN"
  | "BOOKING_NOT_FOUND"
  | "CANCEL_REASON_MISSING" // neither "on the client's wish" nor "the owner herself" chosen (M-3/AK5)
  | "ALREADY_CANCELLED"
  | "STALE";

export type AssignError =
  | "NOT_LOGGED_IN"
  | "BOOKING_NOT_FOUND"
  | "NOT_CONFIRMED" // only a confirmed booking gets its client changed (M-6/AK6)
  | "STALE" // the booking changed since the detail page was opened (M-3/AK8)
  | "CLIENT_NOT_FOUND";
