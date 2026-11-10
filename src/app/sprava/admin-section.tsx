import Link from "next/link";
import { type OwnerBooking, ownerOverview } from "@/modules/bookings";
import { texts } from "@/texts/cs";
import { confirmAction, logoutAction } from "../actions";
import { formatDateTime, formatDay, formatTime, isWholeDay, pragueDayOf } from "../format";
import { sessionToken } from "../session";
import { AdminNav } from "./admin-nav";
import { BookingStatus } from "./booking-status";
import { LoginForm } from "./login-form";

export type OverviewQuery = { pohled?: string; den?: string };

function ConfirmButton({ booking }: { booking: OwnerBooking }) {
  return (
    <form action={confirmAction}>
      <input type="hidden" name="bookingId" value={booking.id} />
      <button type="submit" aria-label={`${texts.admin.confirm}: ${booking.customerName}`}>
        {texts.admin.confirm}
      </button>
    </form>
  );
}

// Link to the booking's detail, where it can be cancelled (spec M-3).
function DetailLink({ booking }: { booking: OwnerBooking }) {
  return (
    <Link href={`/sprava/rezervace/${booking.id}`} aria-label={`${texts.admin.openDetail}: ${booking.customerName}`}>
      {texts.admin.openDetail}
    </Link>
  );
}

// The overview is loaded only with a valid login; the module checks it on the server (spec Z-2).
// The view and day travel in the address (?pohled=den|tyden&den=YYYY-MM-DD), so it works without JavaScript.
export async function AdminSection({ searchParams }: { searchParams: Promise<OverviewQuery> }) {
  const query = await searchParams;
  const overview = await ownerOverview(await sessionToken(), { view: query.pohled === "den" ? "day" : "week", date: query.den });
  if (!overview.ok) return <LoginForm />;
  const t = texts.admin;
  const { view, days, previous, next, pending, bookings, blocks } = overview.data;
  const viewParam = view === "day" ? "den" : "tyden";

  return (
    <>
      <AdminNav />
      <form action={logoutAction}>
        <button type="submit">{t.logout}</button>
      </form>

      {/* M-1/AK1: every pending booking, whatever days are shown below. */}
      <section aria-labelledby="pending-heading" className="border-2 border-amber-500 p-4">
        <h2 id="pending-heading">{t.pendingHeading}</h2>
        {pending.length === 0 ? (
          <p>{t.noPending}</p>
        ) : (
          <ul>
            {pending.map((booking) => (
              <li key={booking.id} data-testid="pending-row">
                {formatDateTime(booking.startsAt)} · {booking.serviceName} · {booking.customerName} · {booking.customerPhone}{" "}
                <ConfirmButton booking={booking} /> <DetailLink booking={booking} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <nav aria-label={t.overviewLabel}>
        <ul>
          <li>
            <Link href={`/sprava?pohled=${viewParam}&den=${previous}`}>{view === "day" ? t.previousDay : t.previousWeek}</Link>
          </li>
          <li>
            <Link href={`/sprava?pohled=${viewParam}`}>{t.today}</Link>
          </li>
          <li>
            <Link href={`/sprava?pohled=${viewParam}&den=${next}`}>{view === "day" ? t.nextDay : t.nextWeek}</Link>
          </li>
          <li>
            {view === "day" ? (
              <Link href={`/sprava?pohled=tyden&den=${days[0]}`}>{t.week}</Link>
            ) : (
              <Link href={`/sprava?pohled=den&den=${days[0]}`}>{t.day}</Link>
            )}
          </li>
        </ul>
      </nav>

      {days.map((day) => {
        const dayBookings = bookings.filter((booking) => pragueDayOf(booking.startsAt) === day);
        const dayBlocks = blocks.filter((block) => pragueDayOf(block.startsAt) <= day && pragueDayOf(new Date(block.endsAt.getTime() - 1)) >= day);
        return (
          <section key={day} aria-label={formatDay(day)} data-testid="overview-day">
            <h2>{formatDay(day)}</h2>
            {dayBookings.length === 0 && dayBlocks.length === 0 ? (
              <p>{t.dayEmpty}</p>
            ) : (
              <ul>
                {dayBlocks.map((block) => (
                  <li key={`${block.startsAt.toISOString()}-${block.endsAt.toISOString()}`} data-testid="block-row">
                    {t.blocked} {isWholeDay(block) ? t.blocks.wholeDayLabel : `${formatTime(block.startsAt)}–${formatTime(block.endsAt)}`}
                  </li>
                ))}
                {dayBookings.map((booking) => (
                  <li key={booking.id} data-testid="booking-row">
                    {formatTime(booking.startsAt)}–{formatTime(booking.endsAt)} · {booking.serviceName} · {t.places[booking.location]} ·{" "}
                    {booking.customerName} · {booking.customerPhone} · <BookingStatus status={booking.status} />
                    {booking.status === "pending" && <ConfirmButton booking={booking} />} <DetailLink booking={booking} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
