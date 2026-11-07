import { z } from "zod";

// Input of the client booking form in phase 2 (spec F-1, F-6). The full form is phase 5 (F-4).
export const CreateBookingInput = z.object({
  serviceId: z.uuid(),
  date: z.iso.date(),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().regex(/^\+?[0-9 ]{9,20}$/),
  formToken: z.uuid(),
});

export type BookingError = "INVALID_INPUT" | "TIME_NOT_OFFERED" | "SERVICE_NOT_FOUND";

export type BookingStatus = "pending" | "confirmed" | "cancelled";

// Summary shown to the client after saving (F-6/AK2); times are instants, src/app shows them in Prague time.
export type BookingSummary = {
  id: string;
  serviceName: string;
  startsAt: Date;
  customerName: string;
  customerPhone: string;
  status: BookingStatus;
};

// One row of the owner's list (M-2/AK1).
export type BookingListItem = {
  id: string;
  startsAt: Date;
  customerName: string;
  customerPhone: string;
  status: BookingStatus;
};

export type ConfirmError = "NOT_LOGGED_IN" | "BOOKING_NOT_FOUND" | "NOT_PENDING";
