import Link from "next/link";
import { notFound } from "next/navigation";
import { bookingDetail } from "@/modules/bookings";
import { texts } from "@/texts/cs";
import { formatDateTime, formatTime } from "../../../format";
import { sessionToken } from "../../../session";
import { AdminNav } from "../../admin-nav";
import { BookingStatus } from "../../booking-status";
import { LoginForm } from "../../login-form";
import { CancelForm, ConfirmFromDetail } from "./detail-forms";

// The module checks the login on the server (Z-2); an unknown ID is a 404 page.
export async function DetailSection({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await bookingDetail(await sessionToken(), id);
  if (!result.ok) {
    if (result.error === "NOT_LOGGED_IN") return <LoginForm />;
    notFound();
  }
  const booking = result.data;
  const t = texts.admin.detail;

  return (
    <>
      <AdminNav />
      <p>
        <Link href="/sprava">{t.back}</Link>
      </p>
      <dl data-testid="booking-detail">
        <dt>{t.when}</dt>
        <dd>
          {formatDateTime(booking.startsAt)}–{formatTime(booking.endsAt)}
        </dd>
        <dt>{t.service}</dt>
        <dd>{booking.serviceName}</dd>
        <dt>{t.duration}</dt>
        <dd>
          {booking.serviceDurationMinutes} {texts.booking.minutes}
        </dd>
        <dt>{t.price}</dt>
        <dd>
          {booking.servicePriceCzk} {texts.booking.currency}
        </dd>
        <dt>{t.place}</dt>
        <dd>{texts.admin.places[booking.location]}</dd>
        <dt>{t.name}</dt>
        <dd>{booking.customerName}</dd>
        <dt>{t.phone}</dt>
        <dd>{booking.customerPhone}</dd>
        {booking.customerAddress && (
          <>
            <dt>{t.address}</dt>
            <dd>{booking.customerAddress}</dd>
          </>
        )}
        {booking.note && (
          <>
            <dt>{t.note}</dt>
            <dd>{booking.note}</dd>
          </>
        )}
        <dt>{t.status}</dt>
        <dd>
          <BookingStatus status={booking.status} />
          {booking.cancelledBy && <span data-testid="cancelled-by"> ({t.cancelledBy[booking.cancelledBy]})</span>}
        </dd>
        <dt>{t.source}</dt>
        <dd>{t.sources[booking.source]}</dd>
      </dl>

      {/* M-3/AK5: a cancelled booking cannot be confirmed or edited. */}
      {booking.status === "cancelled" ? (
        <p>{t.cancelledNote}</p>
      ) : (
        <>
          {booking.status === "pending" && <ConfirmFromDetail id={booking.id} version={booking.version} name={booking.customerName} />}
          <CancelForm id={booking.id} version={booking.version} />
        </>
      )}
    </>
  );
}
