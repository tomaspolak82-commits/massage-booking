import Link from "next/link";
import { AUDIT_ACTIONS, listAudit, type StoredAuditEntry } from "@/modules/audit";
import { bookingNames } from "@/modules/bookings";
import { listAllServices } from "@/modules/services";
import { texts } from "@/texts/cs";
import { formatDateTime } from "../../format";
import { sessionToken } from "../../session";
import { AdminNav } from "../admin-nav";
import { LoginForm } from "../login-form";
import { ACTION_TEXTS, changeLines } from "./audit-text";

type Param = string | string[] | undefined;
export type AuditQuery = { od?: Param; do?: Param; typ?: Param; rezervace?: Param; strana?: Param };

const one = (value: Param) => (Array.isArray(value) ? value[0] : value) ?? "";

// What the entry is about: the booking's name while it exists, "smazaná rezervace" after (M-11/AK1, question 82),
// the service's name, the day of the week; blocks, rules and contact need nothing more.
function Subject({ entry, names, services }: { entry: StoredAuditEntry; names: Record<string, string>; services: Record<string, string> }) {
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
  if (entry.action === "schedule.updated") return <> ({texts.settings.weekdays[Number(entry.entityId) - 1] ?? entry.entityId})</>;
  return null;
}

// The module checks the login on the server (Z-2). Names come from the bookings and services modules for the IDs
// of this page only; joining two modules for display is the job of app/ (docs/architecture.md, question 82).
export async function AuditSection({ searchParams }: { searchParams: Promise<AuditQuery> }) {
  const query = await searchParams;
  const token = await sessionToken();
  const filter = { from: one(query.od), to: one(query.do), action: one(query.typ), entityId: one(query.rezervace), page: one(query.strana) || 1 };
  const result = await listAudit(token, filter);
  if (!result.ok && result.error === "NOT_LOGGED_IN") return <LoginForm />;
  const t = texts.audit;

  const entries = result.ok ? result.data.entries : [];
  const names = await bookingNames(
    token,
    entries.filter((entry) => entry.action.startsWith("booking.")).map((entry) => entry.entityId),
  );
  const services = await listAllServices(token);
  const serviceNames: Record<string, string> = services.ok ? Object.fromEntries(services.data.map((service) => [service.id, service.name])) : {};
  const pageLink = (page: number) => {
    const params = new URLSearchParams();
    if (filter.from) params.set("od", filter.from);
    if (filter.to) params.set("do", filter.to);
    if (filter.action) params.set("typ", filter.action);
    if (filter.entityId) params.set("rezervace", filter.entityId);
    params.set("strana", String(page));
    return `/sprava/audit?${params.toString()}`;
  };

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
        <table>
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
                <td>{formatDateTime(entry.occurredAt)}</td>
                <td>{t.actors[entry.actor]}</td>
                <td>
                  {ACTION_TEXTS[entry.action]}
                  <Subject entry={entry} names={names.ok ? names.data : {}} services={serviceNames} />
                </td>
                <td>
                  <ul>
                    {changeLines(entry).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
