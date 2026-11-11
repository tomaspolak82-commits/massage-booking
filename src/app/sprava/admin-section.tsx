import Link from "next/link";
import { type OwnerBooking, ownerOverview } from "@/modules/bookings";
import { type ClientSummary, clientChoices } from "@/modules/clients";
import { texts } from "@/texts/cs";
import { confirmAction, logoutAction } from "../actions";
import { formatDateTime, formatDay, formatTime, isWholeDay, pragueDayOf } from "../format";
import { sessionToken } from "../session";
import { AdminNav } from "./admin-nav";
import { BookingStatus } from "./booking-status";
import { ClientSelect } from "./client-select";
import { LoginForm } from "./login-form";

export type OverviewQuery = { pohled?: string; den?: string };

// Clients to choose from and, per pending booking, the cards with the same phone or name (M-6/AK1).
type Choices = { clients: ClientSummary[]; suggested: Map<string, string[]> };

// Confirming chooses the client of the card file at once (spec M-6/AK1); the same booking may show in the bar and
// in the day, so the field's ID carries where it is.
function ConfirmButton({ booking, where, choices }: { booking: OwnerBooking; where: string; choices: Choices }) {
  return (
    <form action={confirmAction}>
      <input type="hidden" name="bookingId" value={booking.id} />
      <ClientSelect id={`client-${where}-${booking.id}`} bookingName={booking.customerName} clients={choices.clients} suggested={choices.suggested.get(booking.id) ?? []} />{" "}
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
  const token = await sessionToken();
  const overview = await ownerOverview(token, { view: query.pohled === "den" ? "day" : "week", date: query.den });
  if (!overview.ok) return <LoginForm />;
  const t = texts.admin;
  const { view, days, previous, next, pending, bookings, blocks } = overview.data;
  // Every pending booking is in the bar; the shown days only repeat some of them.
  const found = await clientChoices(token, pending.map((booking) => ({ name: booking.customerName, phone: booking.customerPhone })));
  if (!found.ok) return <LoginForm />;
  const choices: Choices = { clients: found.data.clients, suggested: new Map(pending.map((booking, index) => [booking.id, found.data.suggested[index]])) };
  const viewParam = view === "day" ? "den" : "tyden";

  return (
    <>
      <AdminNav />
      <form action={logoutAction}>
        <button type="submit">{t.logout}</button>
      </form>

      {/* M-1/AK1: every pending booking, whatever days are shown below. With none, only the sentence that says so,
          without the heading above it (Tomáš 2026-11-11). */}
      <section aria-label={t.pendingHeading} className="bg-pending">
        {pending.length === 0 ? (
          <p>{t.noPending}</p>
        ) : (
          <>
          <h2>{t.pendingHeading}</h2>
          <ul>
            {pending.map((booking) => (
              <li key={booking.id} data-testid="pending-row">
                {formatDateTime(booking.startsAt)} · {booking.serviceName} · {booking.customerName} · {booking.customerPhone}{" "}
                <ConfirmButton booking={booking} where="bar" choices={choices} /> <DetailLink booking={booking} />
              </li>
            ))}
          </ul>
          </>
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
                    {booking.status === "pending" && <ConfirmButton booking={booking} where="day" choices={choices} />} <DetailLink booking={booking} />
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
