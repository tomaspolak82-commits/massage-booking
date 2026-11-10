"use client";

import { useActionState } from "react";
import { texts } from "@/texts/cs";
import { type AdminFormState, cancelBookingAction, confirmFromDetailAction, updateBookingAction } from "../../admin-actions";
import { FormMessage } from "../../form-message";

const initial: AdminFormState = { status: "idle" };

// Both forms send the version of the shown booking; a booking changed meanwhile is refused (M-3/AK8).
export function ConfirmFromDetail({ id, version, name }: { id: string; version: number; name: string }) {
  const [state, action, pending] = useActionState(confirmFromDetailAction, initial);
  return (
    <form action={action}>
      {state.status === "error" && <FormMessage state={state} />}
      <input type="hidden" name="bookingId" value={id} />
      <input type="hidden" name="version" value={version} />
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
  // After an error or a warning the fields show what was sent (React resets the form to its default values).
  const sent = state.status === "error" || state.status === "confirm" ? state.values : null;
  const value = (name: keyof EditableBooking) => (sent ? (sent[name] ?? "") : String(booking[name]));

  return (
    <form action={action} aria-labelledby="edit-heading">
      <h2 id="edit-heading">{t.editHeading}</h2>
      <FormMessage state={state} />
      {state.status === "confirm" && (
        <div role="alert" data-testid="violations">
          <p>{t.warningHeading}</p>
          <ul>
            {state.violations.map((code) => (
              <li key={code}>{texts.violations[code]}</li>
            ))}
          </ul>
          <p>{t.warningHint}</p>
        </div>
      )}
      <input type="hidden" name="bookingId" value={booking.id} />
      <input type="hidden" name="version" value={booking.version} />
      <p>
        <label htmlFor="edit-service">{t.service}</label>
        <select id="edit-service" name="serviceId" defaultValue={value("serviceId")} key={`service-${value("serviceId")}`}>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.name}
            </option>
          ))}
        </select>
      </p>
      <fieldset key={`location-${value("location")}`}>
        <legend>{t.place}</legend>
        {(["studio", "client_home"] as const).map((place) => (
          <label key={place}>
            <input type="radio" name="location" value={place} defaultChecked={value("location") === place} /> {texts.admin.places[place]}
          </label>
        ))}
      </fieldset>
      <p>
        <label htmlFor="edit-date">{t.date}</label>
        <input id="edit-date" name="date" type="date" required defaultValue={value("date")} />
      </p>
      <p>
        <label htmlFor="edit-time">{t.time}</label>
        <input id="edit-time" name="time" type="time" step={300} required defaultValue={value("time")} />
      </p>
      <p>
        <label htmlFor="edit-name">{t.name}</label>
        <input id="edit-name" name="name" required maxLength={100} defaultValue={value("name")} />
      </p>
      <p>
        <label htmlFor="edit-phone">{t.phone}</label>
        <input id="edit-phone" name="phone" type="tel" required defaultValue={value("phone")} />
      </p>
      <p>
        <label htmlFor="edit-address">{t.address}</label>
        <input id="edit-address" name="address" maxLength={200} aria-describedby="edit-address-hint" defaultValue={value("address")} />
        <span id="edit-address-hint">{t.addressHint}</span>
      </p>
      <p>
        <label htmlFor="edit-note">{t.note}</label>
        <textarea id="edit-note" name="note" maxLength={500} defaultValue={value("note")} />
      </p>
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
