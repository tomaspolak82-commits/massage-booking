import Link from "next/link";
import { notFound } from "next/navigation";
import { bookingDetail } from "@/modules/bookings";
import { clientChoices } from "@/modules/clients";
import { listAllServices } from "@/modules/services";
import { texts } from "@/texts/cs";
import { formatDateTime, formatTime, pragueDayOf } from "../../../format";
import { sessionToken } from "../../../session";
import { AdminNav } from "../../admin-nav";
import { BookingStatus } from "../../booking-status";
import { LoginForm } from "../../login-form";
import { AssignClientForm, CancelForm, ConfirmFromDetail, DeleteForm, EditForm } from "./detail-forms";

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
  // Active services to choose from; the booked one stays among them under its saved name even when switched off
  // or changed since (R-13): keeping it keeps the saved snapshot (M-3/AK6).
  const services = await listAllServices(await sessionToken());
  const active = services.ok ? services.data.filter((service) => service.active && service.id !== booking.serviceId) : [];
  const choices = [{ id: booking.serviceId, name: booking.serviceName }, ...active.map(({ id, name }) => ({ id, name }))];
  // The card file: clients to choose from when confirming (M-6/AK1) and the client the booking belongs to.
  const found = await clientChoices(await sessionToken(), [{ name: booking.customerName, phone: booking.customerPhone }]);
  if (!found.ok) return <LoginForm />;
  const client = found.data.clients.find((candidate) => candidate.id === booking.clientId);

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
        <dt>{texts.admin.client.label}</dt>
        <dd>
          <span data-testid="booking-client">{client ? `${client.name} · ${client.phone}` : texts.admin.client.none}</span>
          {client && (
            <>
              {" "}
              <Link href={`/sprava/klienti/${client.id}`}>{texts.admin.clients.openCard}</Link>
            </>
          )}
        </dd>
      </dl>
      <p>
        <Link href={`/sprava/audit?rezervace=${booking.id}`}>{texts.audit.historyLink}</Link>
      </p>

      {/* M-3/AK5: a cancelled booking cannot be confirmed or edited. */}
      {booking.status === "cancelled" ? (
        <p>{t.cancelledNote}</p>
      ) : (
        <>
          {booking.status === "pending" && (
            <ConfirmFromDetail
              id={booking.id}
              version={booking.version}
              name={booking.customerName}
              clients={found.data.clients}
              suggested={found.data.suggested[0]}
            />
          )}
          {booking.status === "confirmed" && (
            <AssignClientForm
              id={booking.id}
              version={booking.version}
              name={booking.customerName}
              clientId={booking.clientId}
              clients={found.data.clients}
              suggested={found.data.suggested[0]}
            />
          )}
          <EditForm
            booking={{
              id: booking.id,
              version: booking.version,
              serviceId: booking.serviceId,
              location: booking.location,
              date: pragueDayOf(booking.startsAt),
              time: formatTime(booking.startsAt),
              name: booking.customerName,
              phone: booking.customerPhone,
              address: booking.customerAddress ?? "",
              note: booking.note ?? "",
            }}
            services={choices}
          />
          <CancelForm id={booking.id} version={booking.version} />
        </>
      )}
      {/* M-11: any booking can be deleted, a cancelled one too (question 77). */}
      <DeleteForm id={booking.id} version={booking.version} />
    </>
  );
}
