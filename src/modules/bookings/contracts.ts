import { z } from "zod";

// Input of the client booking form (spec F-1, F-3, F-6). The full form is phase 5 (F-4).
export const CreateBookingInput = z.object({
  serviceId: z.uuid(),
  date: z.iso.date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().regex(/^\+?[0-9 ]{9,20}$/),
  formToken: z.uuid(),
});

// Rule codes come from domain/availability.ts (one code per rule that can fail, docs/architecture.md).
export type BookingError =
  | "INVALID_INPUT"
  | "SERVICE_NOT_FOUND"
  | "BOOKING_CLOSED"
  | "TOO_FAR_AHEAD"
  | "DAY_CLOSED"
  | "OUTSIDE_HOURS"
  | "NOT_ON_GRID"
  | "TIME_NOT_OFFERED"
  | "SLOT_TAKEN";

// What the client can pick (F-3): bookable days, the chosen day and its free start times (Prague "HH:MM").
export type BookingOptions = { days: string[]; date: string; times: string[] };

export type BookingStatus = "pending" | "confirmed" | "cancelled";

// Summary shown to the client after saving (F-6/AK2); times are instants, src/app shows them in Prague time.
// The service name is the one saved with the booking (R-13), also when the same form is sent again later.
export type BookingSummary = {
  id: string;
  serviceName: string;
  startsAt: Date;
  customerName: string;
  customerPhone: string;
  status: BookingStatus;
};

// One row of the owner's list (M-2/AK1). The service name is the one saved with the booking (R-13).
export type BookingListItem = {
  id: string;
  startsAt: Date;
  serviceName: string;
  customerName: string;
  customerPhone: string;
  status: BookingStatus;
};

export type ConfirmError = "NOT_LOGGED_IN" | "BOOKING_NOT_FOUND" | "NOT_PENDING";
