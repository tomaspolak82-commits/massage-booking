import Link from "next/link";
import { notFound } from "next/navigation";
import { clientBookings } from "@/modules/bookings";
import { clientCard } from "@/modules/clients";
import { texts } from "@/texts/cs";
import { formatDateTime, formatDay, pragueDayOf } from "../../../format";
import { sessionToken } from "../../../session";
import { AdminNav } from "../../admin-nav";
import { BookingStatus } from "../../booking-status";
import { LoginForm } from "../../login-form";
import { ContactsForm, DeleteClientForm, NewNoteForm, NoteForms } from "./card-forms";

// The card and the booking history come from two modules; the page puts them together (plan phase 7, T1). The
// modules check the login on the server (Z-2, M-6/AK7); an unknown ID is a 404 page.
export async function CardSection({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await clientCard(await sessionToken(), id);
  if (!card.ok) {
    if (card.error === "NOT_LOGGED_IN") return <LoginForm />;
    notFound();
  }
  const history = await clientBookings(await sessionToken(), id);
  if (!history.ok) return <LoginForm />;
  const client = card.data;
  const t = texts.admin.clients;
  // The new note's date of the massage starts as today in Prague (M-6/AK5). Read after the login, at request time.
  const today = pragueDayOf(new Date());

  return (
    <>
      <AdminNav />
      <p>
        <Link href="/sprava/klienti">{t.back}</Link>
      </p>
      <p data-testid="client-heading">
        {client.name} · {client.phone}
      </p>
      <p>
        <Link href={`/sprava/audit?klient=${client.id}`}>{texts.audit.clientHistoryLink}</Link>
      </p>

      <section aria-labelledby="contacts-heading">
        <h2 id="contacts-heading">{t.contactsHeading}</h2>
        <p>{t.contactsHint}</p>
        <ContactsForm client={{ id: client.id, version: client.version, name: client.name, phone: client.phone, address: client.address ?? "" }} />
      </section>

      <section aria-labelledby="history-heading">
        <h2 id="history-heading">{t.historyHeading}</h2>
        {history.data.length === 0 ? (
          <p>{t.noBookings}</p>
        ) : (
          <ul data-testid="client-history">
            {history.data.map((booking) => (
              <li key={booking.id}>
                {formatDateTime(booking.startsAt)} · {booking.serviceName} · <BookingStatus status={booking.status} />{" "}
                <Link href={`/sprava/rezervace/${booking.id}`} aria-label={`${texts.admin.openDetail}: ${formatDateTime(booking.startsAt)}`}>
                  {texts.admin.openDetail}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="notes-heading">
        <h2 id="notes-heading">{t.notesHeading}</h2>
        <p>{t.notesIntro}</p>
        <NewNoteForm clientId={client.id} today={today} />
        {client.notes.length === 0 ? (
          <p>{t.noNotes}</p>
        ) : (
          client.notes.map((note) => (
            <section key={note.id} aria-label={t.noteLabel(formatDay(note.noteDate))} data-testid="client-note">
              <NoteForms note={note} />
            </section>
          ))
        )}
      </section>
      {/* Only a client without any booking can be deleted (M-6/AK8); the database refuses the others anyway. */}
      {history.data.length === 0 && (
        <section aria-label={t.deleteHeading}>
          <DeleteClientForm clientId={client.id} />
        </section>
      )}
    </>
  );
}
