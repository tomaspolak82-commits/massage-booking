import type { AffectedBooking } from "@/modules/bookings";
import { formatDateTime, formatTime } from "../format";

// Bookings a block or a new schedule would affect (spec R-14/AK1, M-10/AK1): time, name and phone, so the owner
// can call the clients. Nothing is saved until she sends the form again with the confirmation.
export function AffectedBookings({ heading, hint, affected }: { heading: string; hint: string; affected: AffectedBooking[] }) {
  return (
    <div role="alert" data-testid="affected">
      <p>{heading}</p>
      <ul>
        {affected.map((booking) => (
          <li key={booking.id}>
            {formatDateTime(booking.startsAt)}–{formatTime(booking.endsAt)}, {booking.customerName}, {booking.customerPhone}
          </li>
        ))}
      </ul>
      <p>{hint}</p>
    </div>
  );
}
