import type { ClientSummary } from "@/modules/clients";
import { texts } from "@/texts/cs";

// The client of the card file a booking goes to (spec M-6/AK1, AK6). Clients with the same phone or name come first;
// with any of them nothing is chosen beforehand and the owner must pick (no doubled cards); without them a new card
// is chosen, so confirming stays one click. Every other client can be picked too (Codex review of phase 7).
export function ClientSelect({
  id,
  bookingName,
  clients,
  suggested,
  value,
}: {
  id: string;
  bookingName?: string;
  clients: ClientSummary[];
  suggested: string[];
  value?: string;
}) {
  const t = texts.admin.client;
  const byId = new Map(clients.map((client) => [client.id, client]));
  const first = suggested.map((clientId) => byId.get(clientId)).filter((client) => client !== undefined);
  const others = clients.filter((client) => !suggested.includes(client.id));
  // The text is the option's label attribute, not its content: a row of the overview then holds only its own
  // booking's words, not the names of every client in the card file (the browser and screen readers show the label).
  const option = (client: ClientSummary) => <option key={client.id} value={client.id} label={`${client.name} · ${client.phone}`} />;
  return (
    <>
      <label htmlFor={id}>{t.label}</label>{" "}
      <select id={id} name="client" required defaultValue={value ?? (first.length === 0 ? "new" : "")} aria-label={bookingName ? `${t.label}: ${bookingName}` : undefined}>
        {first.length > 0 && (
          <option value="" disabled>
            {t.choose}
          </option>
        )}
        {first.length > 0 && <optgroup label={t.suggested}>{first.map(option)}</optgroup>}
        <option value="new">
          {bookingName ? `${t.newClient}: ${bookingName}` : t.newClient}
        </option>
        {others.length > 0 && <optgroup label={t.others}>{others.map(option)}</optgroup>}
      </select>
    </>
  );
}
