"use client";

import { useActionState } from "react";
import { texts } from "@/texts/cs";
import { formatDateTime, formatTime } from "../../format";
import { type AdminFormState, addBlockAction, removeBlockAction } from "../admin-actions";
import { FormMessage } from "../form-message";

const initial: AdminFormState = { status: "idle" };

// M-5/AK1, R-14/AK1: a block over pending or confirmed bookings saves nothing at first. The form lists them (name,
// time, phone) and offers "Přesto zablokovat", which sends the same values with the server's fingerprint (T3).
export function BlockForm() {
  const [state, action, pending] = useActionState(addBlockAction, initial);
  const t = texts.admin.blocks;
  // After an error or a warning the fields show what was sent (React resets the form to its default values).
  const sent = state.status === "error" || state.status === "confirm" ? state.values : {};
  const affected = state.status === "confirm" ? (state.affected ?? []) : [];

  return (
    <form action={action} aria-labelledby="block-heading">
      <h2 id="block-heading">{t.newHeading}</h2>
      <FormMessage state={state} />
      {state.status === "confirm" && (
        <div role="alert" data-testid="affected">
          <p>{t.warningHeading}</p>
          <ul>
            {affected.map((booking) => (
              <li key={booking.id}>
                {formatDateTime(booking.startsAt)}–{formatTime(booking.endsAt)}, {booking.customerName}, {booking.customerPhone}
              </li>
            ))}
          </ul>
          <p>{t.warningHint}</p>
        </div>
      )}
      <p>
        <label htmlFor="block-date">{t.date}</label>
        <input id="block-date" name="date" type="date" required defaultValue={sent.date ?? ""} key={`date-${sent.date ?? ""}`} />
      </p>
      <p>
        <label key={`whole-${sent.wholeDay ?? ""}`}>
          <input type="checkbox" name="wholeDay" defaultChecked={sent.wholeDay === "on"} /> {t.wholeDay}
        </label>
      </p>
      <p>
        <label htmlFor="block-from">{t.from}</label>
        <input id="block-from" name="from" type="time" step={300} aria-describedby="block-times-hint" defaultValue={sent.from ?? ""} key={`from-${sent.from ?? ""}`} />
      </p>
      <p>
        <label htmlFor="block-to">{t.to}</label>
        <input id="block-to" name="to" type="time" step={300} aria-describedby="block-times-hint" defaultValue={sent.to ?? ""} key={`to-${sent.to ?? ""}`} />
        <span id="block-times-hint">{t.timesHint}</span>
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

// Removing a block offers its time again (M-5/AK1). The label names the block for screen readers.
export function RemoveBlock({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState(removeBlockAction, initial);
  return (
    <form action={action}>
      {state.status === "error" && <FormMessage state={state} />}
      <input type="hidden" name="blockId" value={id} />
      <button type="submit" disabled={pending} aria-label={`${texts.admin.blocks.remove}: ${label}`}>
        {texts.admin.blocks.remove}
      </button>
    </form>
  );
}
