import type { OwnerBooking } from "@/modules/bookings";
import { texts } from "@/texts/cs";

// Every state has its own colour and border style and always its text too, never colour alone (spec M-2/AK3, N-2/AK5).
const STATUS_CLASS = {
  pending: "bg-pending text-ink border-2 border-dashed border-line",
  confirmed: "bg-confirmed text-ink border-2 border-solid border-line",
  cancelled: "bg-cancelled text-ink line-through border-2 border-dotted border-line",
} as const;

export function BookingStatus({ status }: { status: OwnerBooking["status"] }) {
  return (
    <span className={`${STATUS_CLASS[status]} inline-block rounded-full px-2.5 font-semibold`} data-testid="booking-status">
      {texts.status[status]}
    </span>
  );
}
