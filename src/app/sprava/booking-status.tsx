import type { OwnerBooking } from "@/modules/bookings";
import { texts } from "@/texts/cs";

// Every state has its own colour and always its text too, never colour alone (spec M-2/AK3, N-2).
const STATUS_CLASS = {
  pending: "bg-amber-100 text-amber-900",
  confirmed: "bg-green-100 text-green-900",
  cancelled: "bg-gray-100 text-gray-700 line-through",
} as const;

export function BookingStatus({ status }: { status: OwnerBooking["status"] }) {
  return (
    <span className={STATUS_CLASS[status]} data-testid="booking-status">
      {texts.status[status]}
    </span>
  );
}
