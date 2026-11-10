"use client";

import { useActionState } from "react";
import { texts } from "@/texts/cs";
import { type AdminFormState, cancelRangeAction } from "../admin-actions";
import { AffectedBookings } from "../affected-bookings";
import { FormMessage } from "../form-message";

const initial: AdminFormState = { status: "idle" };

// M-12/AK1, AK2: the first sending cancels nothing and lists the pending and confirmed bookings of the days with
// their count; "Zrušit vše" sends the same days with the server's fingerprint (T3). A list changed meanwhile is
// shown again. After cancelling, the page lists the clients to call.
export function CancelRangeForm() {
  const [state, action, pending] = useActionState(cancelRangeAction, initial);
  const t = texts.admin.cancelRange;
  // After an error or a warning the fields show what was sent (React resets the form to its default values).
  const sent = state.status === "error" || state.status === "confirm" ? state.values : {};
  const affected = state.status === "confirm" ? (state.affected ?? []) : [];
  const done = state.status === "saved" ? (state.done ?? []) : null;

  return (
    <form action={action} aria-labelledby="cancel-range-form-heading">
      <h2 id="cancel-range-form-heading">{t.heading}</h2>
      {state.status === "error" && <FormMessage state={state} />}
      {state.status === "confirm" && (
        <>
          <p>{t.count(affected.length)}</p>
          <AffectedBookings heading={t.warningHeading} hint={t.warningHint} affected={affected} />
        </>
      )}
      {done && done.length === 0 && <p role="status">{t.nothing}</p>}
      {done && done.length > 0 && <AffectedBookings heading={t.doneHeading} hint={t.count(done.length)} affected={done} />}
      <p>
        <label htmlFor="range-from">{t.from}</label>
        <input id="range-from" name="from" type="date" required defaultValue={sent.from ?? ""} key={`from-${sent.from ?? ""}`} />
      </p>
      <p>
        <label htmlFor="range-to">{t.to}</label>
        <input id="range-to" name="to" type="date" aria-describedby="range-to-hint" defaultValue={sent.to ?? ""} key={`to-${sent.to ?? ""}`} />
        <span id="range-to-hint">{t.toHint}</span>
      </p>
      <button type="submit" disabled={pending}>
        {t.show}
      </button>
      {state.status === "confirm" && (
        <button type="submit" name="confirm" value={state.fingerprint} disabled={pending}>
          {t.cancelAll}
        </button>
      )}
    </form>
  );
}
