"use client";

import { useActionState } from "react";
import type { ClientSummary } from "@/modules/clients";
import { texts } from "@/texts/cs";
import { type AdminFormState, createManualBookingAction } from "../../admin-actions";
import { ClientSelect } from "../../client-select";
import { FormMessage } from "../../form-message";
import { type BookingFieldName, BookingFields, ViolationsWarning } from "../booking-fields";

const initial: AdminFormState = { status: "idle" };
type ServiceChoice = { id: string; name: string };

// M-4/AK1, R-07: the owner's own booking. A time breaking a rule the owner may break saves nothing at first: the form
// lists the rules and offers "Přesto uložit", which sends the same values with the server's fingerprint (T3).
// After saving, the action opens the booking's detail.
// The client of the card file is chosen as at a confirmation (M-6/AK6): the cards with the same phone or name are known
// only after sending, so the server offers them then and the owner must choose.
export function ManualForm({ services, formToken, clients }: { services: ServiceChoice[]; formToken: string; clients: ClientSummary[] }) {
  const [state, action, pending] = useActionState(createManualBookingAction, initial);
  const t = texts.admin.manual;
  // After an error or a warning the fields show what was sent (React resets the form to its default values).
  const sent = state.status === "error" || state.status === "confirm" ? state.values : null;
  const value = (name: BookingFieldName) => (sent ? (sent[name] ?? "") : name === "serviceId" ? (services[0]?.id ?? "") : "");
  const found = state.status === "confirm" ? state.clients : undefined;

  return (
    <form action={action} aria-labelledby="manual-heading">
      <h2 id="manual-heading">{t.heading}</h2>
      <FormMessage state={state} />
      {state.status === "confirm" && state.violations.length > 0 && <ViolationsWarning heading={t.warningHeading} violations={state.violations} />}
      <input type="hidden" name="formToken" value={formToken} />
      <BookingFields idPrefix="manual" value={value} services={services} />
      {found && <p role="alert">{texts.admin.client.suggestedHeading}</p>}
      {found && <input type="hidden" name="clientChecked" value={found.checked} />}
      {found && state.status === "confirm" && state.fingerprint && <input type="hidden" name="confirm" value={state.fingerprint} />}
      {/* A new key draws the field again: React keeps an uncontrolled select's first default value otherwise. */}
      <ClientSelect
        key={found ? `suggested-${found.checked}` : "plain"}
        id="manual-client"
        clients={clients}
        suggested={found?.suggested ?? []}
        value={found ? (sent?.client === "new" ? "" : sent?.client) : (sent?.client ?? "new")}
      />
      <button type="submit" className="border-berry bg-berry text-paper hover:border-berry-dark hover:bg-berry-dark disabled:border-line disabled:bg-cancelled disabled:text-ink" disabled={pending}>
        {t.save}
      </button>
      {state.status === "confirm" && state.violations.length > 0 && (
        <button type="submit" name="confirm" value={state.fingerprint} disabled={pending}>
          {texts.admin.detail.saveAnyway}
        </button>
      )}
    </form>
  );
}
