"use client";

import { useActionState } from "react";
import { texts } from "@/texts/cs";
import { type AdminFormState, createManualBookingAction } from "../../admin-actions";
import { FormMessage } from "../../form-message";
import { type BookingFieldName, BookingFields, ViolationsWarning } from "../booking-fields";

const initial: AdminFormState = { status: "idle" };
type ServiceChoice = { id: string; name: string };

// M-4/AK1, R-07: the owner's own booking. A time breaking a rule the owner may break saves nothing at first: the form
// lists the rules and offers "Přesto uložit", which sends the same values with the server's fingerprint (T3).
// After saving, the action opens the booking's detail.
export function ManualForm({ services, formToken }: { services: ServiceChoice[]; formToken: string }) {
  const [state, action, pending] = useActionState(createManualBookingAction, initial);
  const t = texts.admin.manual;
  // After an error or a warning the fields show what was sent (React resets the form to its default values).
  const sent = state.status === "error" || state.status === "confirm" ? state.values : null;
  const value = (name: BookingFieldName) => (sent ? (sent[name] ?? "") : name === "serviceId" ? (services[0]?.id ?? "") : "");

  return (
    <form action={action} aria-labelledby="manual-heading">
      <h2 id="manual-heading">{t.heading}</h2>
      <FormMessage state={state} />
      {state.status === "confirm" && <ViolationsWarning heading={t.warningHeading} violations={state.violations} />}
      <input type="hidden" name="formToken" value={formToken} />
      <BookingFields idPrefix="manual" value={value} services={services} />
      <button type="submit" disabled={pending}>
        {t.save}
      </button>
      {state.status === "confirm" && (
        <button type="submit" name="confirm" value={state.fingerprint} disabled={pending}>
          {texts.admin.detail.saveAnyway}
        </button>
      )}
    </form>
  );
}
