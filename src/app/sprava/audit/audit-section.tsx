import Link from "next/link";
import { AUDIT_ACTIONS, listAudit, type StoredAuditEntry } from "@/modules/audit";
import { bookingNames, clientBookings } from "@/modules/bookings";
import { clientList } from "@/modules/clients";
import { listAllServices } from "@/modules/services";
import { texts } from "@/texts/cs";
import { formatDateTime } from "../../format";
import { sessionToken } from "../../session";
import { AdminNav } from "../admin-nav";
import { LoginForm } from "../login-form";
import { ACTION_TEXTS, changeLines } from "./audit-text";

type Param = string | string[] | undefined;
export type AuditQuery = { od?: Param; do?: Param; typ?: Param; rezervace?: Param; klient?: Param; strana?: Param };

const one = (value: Param) => (Array.isArray(value) ? value[0] : value) ?? "";

// What the entry is about: the booking's name while it exists, "smazaná rezervace" after (M-11/AK1, question 82),
// the service's name, the day of the week; blocks, rules and contact need nothing more.
function Subject({
  entry,
  names,
  services,
  clients,
}: {
  entry: StoredAuditEntry;
  names: Record<string, string>;
  services: Record<string, string>;
  clients: Record<string, string>;
}) {
  const t = texts.audit;
  if (entry.action.startsWith("booking.")) {
    const name = names[entry.entityId];
    if (!name) return <> ({t.deletedBooking})</>;
    return (
      <>
        {" "}
        (<Link href={`/sprava/rezervace/${entry.entityId}`}>{name}</Link>)
      </>
    );
  }
  if (entry.action.startsWith("service.")) {
    const name = services[entry.entityId] ?? entry.before?.name ?? entry.after?.name;
    return name ? <> ({name})</> : null;
  }
  // Entries of a card and its notes belong to the client (plan phase 7, T5); a client without bookings may have been
  // deleted since, then its name is gone (M-6/AK9).
  if (entry.action.startsWith("client.") || entry.action.startsWith("note.")) {
    const name = clients[entry.entityId];
    if (!name) return <> ({t.deletedClient})</>;
    return (
      <>
        {" "}
        (<Link href={`/sprava/klienti/${entry.entityId}`}>{name}</Link>)
      </>
    );
  }
  if (entry.action === "schedule.updated") return <> ({texts.settings.weekdays[Number(entry.entityId) - 1] ?? entry.entityId})</>;
  return null;
}

// The entries of one client (L-3/AK2): its card and notes (entity = the client) and the bookings assigned to it now,
// so after a reassignment the whole history of a booking goes with it, and a deleted booking (no link left) drops
// out. The audit knows nothing of clients; the list of IDs is put together here (plan phase 7, T6).
async function clientEntities(token: string | undefined, clientId: string): Promise<string[] | undefined> {
  if (!clientId) return undefined;
  const bookings = await clientBookings(token, clientId);
  return [clientId, ...(bookings.ok ? bookings.data.map((booking) => booking.id) : [])];
}

// The module checks the login on the server (Z-2). Names come from the bookings, services and clients modules;
// joining modules for display is the job of app/ (docs/architecture.md, question 82).
export async function AuditSection({ searchParams }: { searchParams: Promise<AuditQuery> }) {
  const query = await searchParams;
  const token = await sessionToken();
  const client = one(query.klient);
  const filter = {
    from: one(query.od),
    to: one(query.do),
    action: one(query.typ),
    entityId: one(query.rezervace),
    entityIds: await clientEntities(token, client),
    page: one(query.strana) || 1,
  };
  const result = await listAudit(token, filter);
  if (!result.ok && result.error === "NOT_LOGGED_IN") return <LoginForm />;
  const t = texts.audit;
  // Names of the cards for the entries and the chosen client. The filter by client opens from the card (its link
  // "Historie klienta v auditu"); the audit page lists no names of clients by itself (question 82).
  const clients = await clientList(token);
  const clientNames: Record<string, string> = clients.ok ? Object.fromEntries(clients.data.map((card) => [card.id, card.name])) : {};

  const entries = result.ok ? result.data.entries : [];
  const names = await bookingNames(
    token,
    entries.filter((entry) => entry.action.startsWith("booking.")).map((entry) => entry.entityId),
  );
  const services = await listAllServices(token);
  const serviceNames: Record<string, string> = services.ok ? Object.fromEntries(services.data.map((service) => [service.id, service.name])) : {};
  // The address of this filter with some values changed; an empty value drops the parameter.
  const filterLink = (changes: { klient?: string; strana?: string }) => {
    const values = { od: filter.from, do: filter.to, typ: filter.action, rezervace: filter.entityId, klient: client, ...changes };
    const params = new URLSearchParams(Object.entries(values).filter(([, value]) => value) as [string, string][]);
    return `/sprava/audit?${params.toString()}`;
  };
  const pageLink = (page: number) => filterLink({ strana: String(page) });
  // An entry of a deleted booking names nobody (M-11/AK1, question 82), not even by the client's card.
  const namesFor = (entry: StoredAuditEntry) => (entry.action.startsWith("booking.") && !(names.ok && names.data[entry.entityId]) ? {} : clientNames);

  return (
    <>
      <AdminNav />
      <p>{t.intro}</p>
      <form method="get" action="/sprava/audit" aria-labelledby="audit-filter-heading">
        <h2 id="audit-filter-heading">{t.filterHeading}</h2>
        <p>
          <label htmlFor="audit-from">{t.from}</label>
          <input id="audit-from" name="od" type="date" defaultValue={filter.from} />
        </p>
        <p>
          <label htmlFor="audit-to">{t.to}</label>
          <input id="audit-to" name="do" type="date" defaultValue={filter.to} />
        </p>
        <p>
          <label htmlFor="audit-action">{t.action}</label>
          <select id="audit-action" name="typ" defaultValue={filter.action}>
            <option value="">{t.anyAction}</option>
            {AUDIT_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {ACTION_TEXTS[action]}
              </option>
            ))}
          </select>
        </p>
        {client && (
          <p data-testid="audit-client">
            <input type="hidden" name="klient" value={client} />
            {t.client}: {clientNames[client] ?? t.blank} <Link href={filterLink({ klient: "" })}>{t.anyClient}</Link>
          </p>
        )}
        <p>
          <label htmlFor="audit-booking">{t.booking}</label>
          <input id="audit-booking" name="rezervace" type="text" defaultValue={filter.entityId} />
        </p>
        <button type="submit">{t.show}</button>
      </form>

      {!result.ok ? (
        <p role="alert">{t.invalidFilter}</p>
      ) : entries.length === 0 ? (
        <p>{t.empty}</p>
      ) : (
        // On a phone every entry is a card with the column names as labels; from 40rem a table that scrolls inside its own box if needed (N-1/AK1).
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t.heading}>
        <table className="sm:min-w-176">
          <thead>
            <tr>
              <th scope="col">{t.columns.when}</th>
              <th scope="col">{t.columns.who}</th>
              <th scope="col">{t.columns.what}</th>
              <th scope="col">{t.columns.change}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id} data-testid="audit-row">
                <td data-label={t.columns.when}>{formatDateTime(entry.occurredAt)}</td>
                <td data-label={t.columns.who}>{t.actors[entry.actor]}</td>
                <td data-label={t.columns.what}>
                  {ACTION_TEXTS[entry.action]}
                  <Subject entry={entry} names={names.ok ? names.data : {}} services={serviceNames} clients={clientNames} />
                </td>
                <td data-label={t.columns.change}>
                  <ul>
                    {changeLines(entry, namesFor(entry)).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      {result.ok && (
        <nav aria-label={t.page(result.data.page)}>
          {result.data.page > 1 && <Link href={pageLink(result.data.page - 1)}>{t.newer}</Link>}{" "}
          <span>{t.page(result.data.page)}</span>{" "}
          {result.data.hasNext && <Link href={pageLink(result.data.page + 1)}>{t.older}</Link>}
        </nav>
      )}
    </>
  );
}
