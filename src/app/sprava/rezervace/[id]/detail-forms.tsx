"use client";

import { useActionState } from "react";
import type { ClientSummary } from "@/modules/clients";
import { texts } from "@/texts/cs";
import {
  type AdminFormState,
  assignClientAction,
  cancelBookingAction,
  confirmFromDetailAction,
  deleteBookingAction,
  updateBookingAction,
} from "../../admin-actions";
import { ClientSelect } from "../../client-select";
import { FormMessage } from "../../form-message";
import { type BookingFieldName, BookingFields, ViolationsWarning } from "../booking-fields";

const initial: AdminFormState = { status: "idle" };

// Both forms send the version of the shown booking; a booking changed meanwhile is refused (M-3/AK8).
// The client of the card file is chosen with the confirmation (M-6/AK1); after a refusal the sent choice stays.
export function ConfirmFromDetail({
  id,
  version,
  name,
  clients,
  suggested,
}: {
  id: string;
  version: number;
  name: string;
  clients: ClientSummary[];
  suggested: string[];
}) {
  const [state, action, pending] = useActionState(confirmFromDetailAction, initial);
  return (
    <form action={action}>
      {state.status === "error" && <FormMessage state={state} />}
      <input type="hidden" name="bookingId" value={id} />
      <input type="hidden" name="version" value={version} />
      <ClientSelect
        key={state.status === "error" ? `error-${state.values.client}` : "shown"}
        id="client-detail" bookingName={name} clients={clients} suggested={suggested} value={state.status === "error" ? state.values.client : undefined} />{" "}
      <button type="submit" disabled={pending} aria-label={`${texts.admin.confirm}: ${name}`}>
        {texts.admin.confirm}
      </button>
    </form>
  );
}

export type EditableBooking = {
  id: string;
  version: number;
  serviceId: string;
  location: "studio" | "client_home";
  date: string;
  time: string;
  name: string;
  phone: string;
  address: string;
  note: string;
};
type ServiceChoice = { id: string; name: string };

// M-3/AK3: edit of a booking. A change breaking a rule the owner may break saves nothing at first: the form lists the
// rules and offers "Přesto uložit", which sends the same values with the server's fingerprint (R-07/AK1, T3).
export function EditForm({ booking, services }: { booking: EditableBooking; services: ServiceChoice[] }) {
  const [state, action, pending] = useActionState(updateBookingAction, initial);
  const t = texts.admin.detail;
  // After an error or a warning the fields show what was sent (React resets the form to its default values). After a
  // refusal because the booking changed meanwhile they show it as it is now, with its new version: the old values with
  // the new version would overwrite the other change unseen (question 92). The key renders the fields anew.
  const sent = (state.status === "error" && state.code !== "STALE") || state.status === "confirm" ? state.values : null;
  const value = (name: BookingFieldName) => (sent ? (sent[name] ?? "") : String(booking[name]));

  return (
    <form key={booking.version} action={action} aria-labelledby="edit-heading">
      <h2 id="edit-heading">{t.editHeading}</h2>
      <FormMessage state={state} />
      {state.status === "confirm" && <ViolationsWarning heading={t.warningHeading} violations={state.violations} />}
      <input type="hidden" name="bookingId" value={booking.id} />
      <input type="hidden" name="version" value={booking.version} />
      <BookingFields idPrefix="edit" value={value} services={services} />
      <button type="submit" disabled={pending}>
        {t.save}
      </button>
      {state.status === "confirm" && (
        <button type="submit" name="confirm" value={state.fingerprint} disabled={pending}>
          {t.saveAnyway}
        </button>
      )}
    </form>
  );
}

// M-3/AK5: the owner chooses why she cancels; nothing is chosen beforehand.
export function CancelForm({ id, version }: { id: string; version: number }) {
  const [state, action, pending] = useActionState(cancelBookingAction, initial);
  const t = texts.admin.detail;
  return (
    <form action={action} aria-labelledby="cancel-heading">
      <h2 id="cancel-heading">{t.cancelHeading}</h2>
      {state.status === "error" && <FormMessage state={state} />}
      <input type="hidden" name="bookingId" value={id} />
      <input type="hidden" name="version" value={version} />
      <fieldset>
        <legend>{t.cancelReason}</legend>
        <label>
          <input type="radio" name="cancelledBy" value="client" required /> {t.cancelReasons.client}
        </label>
        <label>
          <input type="radio" name="cancelledBy" value="owner" required /> {t.cancelReasons.owner}
        </label>
      </fieldset>
      <button type="submit" disabled={pending}>
        {t.cancel}
      </button>
    </form>
  );
}

// M-11/AK1: deleting for good, in any state (question 77). The first sending deletes nothing and warns; "Smazat
// natrvalo" sends the server's fingerprint back (question 73, T3). After deleting, the action goes to the overview.
export function DeleteForm({ id, version }: { id: string; version: number }) {
  const [state, action, pending] = useActionState(deleteBookingAction, initial);
  const t = texts.admin.detail;
  return (
    <form action={action} aria-labelledby="delete-heading">
      <h2 id="delete-heading">{t.deleteHeading}</h2>
      <p>{t.deleteIntro}</p>
      {state.status === "error" && <FormMessage state={state} />}
      {state.status === "confirm" && <p role="alert">{t.deleteWarning}</p>}
      <input type="hidden" name="bookingId" value={id} />
      <input type="hidden" name="version" value={version} />
      {state.status === "confirm" ? (
        <button type="submit" name="confirm" value={state.fingerprint} disabled={pending}>
          {t.deleteAnyway}
        </button>
      ) : (
        <button type="submit" disabled={pending}>
          {t.delete}
        </button>
      )}
    </form>
  );
}

// M-6/AK6: the client of a confirmed booking, assigned or changed; the current one is chosen beforehand. A booking
// without a client and with cards of the same phone or name has nothing chosen, as at a confirmation (M-6/AK1).
export function AssignClientForm({
  id,
  version,
  name,
  clientId,
  clients,
  suggested,
}: {
  id: string;
  version: number;
  name: string;
  clientId: string | null;
  clients: ClientSummary[];
  suggested: string[];
}) {
  const [state, action, pending] = useActionState(assignClientAction, initial);
  const t = texts.admin.client;
  return (
    <form action={action} aria-label={t.save}>
      {(state.status === "error" || state.status === "saved") && <FormMessage state={state} />}
      <input type="hidden" name="bookingId" value={id} />
      <input type="hidden" name="version" value={version} />
      {/* After a refusal because the booking changed meanwhile the choice shows its client now, not the one sent:
          sent again with the new version it would overwrite the other change unseen (Codex review of phase 7). */}
      <ClientSelect
        key={state.status === "error" && state.code !== "STALE" ? `error-${state.values.client}` : `shown-${version}`}
        id="client-assign"
        bookingName={name}
        clients={clients}
        suggested={suggested}
        value={state.status === "error" && state.code !== "STALE" ? state.values.client : (clientId ?? undefined)}
      />{" "}
      <button type="submit" disabled={pending}>
        {t.save}
      </button>
    </form>
  );
}
