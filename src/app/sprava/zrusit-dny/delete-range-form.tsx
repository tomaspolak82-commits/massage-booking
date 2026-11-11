"use client";

import { useActionState } from "react";
import { texts } from "@/texts/cs";
import { type AdminFormState, deleteRangeAction } from "../admin-actions";
import { AffectedBookings } from "../affected-bookings";
import { FormMessage } from "../form-message";

const initial: AdminFormState = { status: "idle" };

// M-12/AK3, AK4: deleting for good only the cancelled bookings of the days. The reason is always on the page, not
// behind an icon (Tomáš 2026-11-11). The first sending deletes nothing and lists them; bookings of the days that are
// not cancelled are listed apart with the same reason, and they stay. "Smazat natrvalo" sends the server's
// fingerprint back; a list changed meanwhile is shown again.
export function DeleteRangeForm() {
  const [state, action, pending] = useActionState(deleteRangeAction, initial);
  const t = texts.admin.deleteRange;
  const sent = state.status === "error" || state.status === "confirm" ? state.values : {};
  const affected = state.status === "confirm" ? (state.affected ?? []) : [];
  const kept = state.status === "confirm" || state.status === "saved" ? (state.kept ?? []) : [];
  const done = state.status === "saved" ? (state.done ?? []) : null;

  return (
    <form action={action} aria-labelledby="delete-range-form-heading">
      <h2 id="delete-range-form-heading">{t.heading}</h2>
      <p>{t.safety}</p>
      {state.status === "error" && <FormMessage state={state} />}
      {state.status === "confirm" && (
        <>
          <p>{t.count(affected.length)}</p>
          <AffectedBookings heading={t.warningHeading} hint={t.warningHint} affected={affected} />
        </>
      )}
      {done && done.length === 0 && <p role="status">{t.nothing}</p>}
      {done && done.length > 0 && <AffectedBookings heading={t.doneHeading} hint={t.count(done.length)} affected={done} />}
      {kept.length > 0 && <AffectedBookings heading={t.kept(kept.length)} hint={t.keptHint} affected={kept} />}
      <p>
        <label htmlFor="delete-from">{t.from}</label>
        <input id="delete-from" name="from" type="date" required defaultValue={sent.from ?? ""} key={`from-${sent.from ?? ""}`} />
      </p>
      <p>
        <label htmlFor="delete-to">{t.to}</label>
        <input id="delete-to" name="to" type="date" aria-describedby="delete-to-hint" defaultValue={sent.to ?? ""} key={`to-${sent.to ?? ""}`} />
        <span id="delete-to-hint">{t.toHint}</span>
      </p>
      <button type="submit" disabled={pending}>
        {t.show}
      </button>
      {state.status === "confirm" && (
        <button type="submit" name="confirm" value={state.fingerprint} disabled={pending}>
          {t.deleteAll}
        </button>
      )}
    </form>
  );
}
