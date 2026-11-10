"use client";

import { useActionState } from "react";
import type { OwnerSettings } from "@/modules/settings";
import { texts } from "@/texts/cs";
import { type AdminFormState, saveScheduleAction } from "../admin-actions";
import { AffectedBookings } from "../affected-bookings";
import { FormMessage } from "../form-message";

const initial: AdminFormState = { status: "idle" };

// Working hours of all seven days, saved at once (spec M-8/AK1–2). Times are text fields, because a time
// field in the browser cannot hold 24:00; the server checks the format, the 5-minute step and the order.
// A closed day keeps its times, so unchecking "Zavřeno" brings them back (M-8/AK6). After an error the form
// shows what was sent and says at each wrong day what to fix.
export function ScheduleForm({ schedule }: { schedule: OwnerSettings["schedule"] }) {
  const [state, action, pending] = useActionState(saveScheduleAction, initial);
  const t = texts.settings;
  const sent = state.status === "error" || state.status === "confirm" ? state.values : null;

  return (
    <form action={action} aria-labelledby="schedule-heading">
      <h2 id="schedule-heading">{t.scheduleHeading}</h2>
      <p>{t.scheduleHint}</p>
      <FormMessage state={state} />
      {state.status === "confirm" && (
        <AffectedBookings heading={t.scheduleWarningHeading} hint={t.scheduleWarningHint} affected={state.affected ?? []} />
      )}
      {schedule.map((day, index) => {
        const weekday = index + 1;
        const name = t.weekdays[index];
        const error = state.status === "error" ? state.days?.[weekday] : undefined;
        const errorId = `day-error-${weekday}`;
        const invalid = error ? { "aria-invalid": true, "aria-describedby": errorId } : {};
        return (
          <fieldset key={weekday}>
            <legend>{name}</legend>
            {error && (
              <p id={errorId} data-testid="day-error">
                {t.dayErrors[error].replace("{day}", name)}
              </p>
            )}
            <label>
              <input type="checkbox" name={`closed-${weekday}`} defaultChecked={sent ? sent[`closed-${weekday}`] === "on" : day.closed} /> {t.closed}
            </label>
            <label htmlFor={`opensAt-${weekday}`}>{t.opensAt}</label>
            <input
              id={`opensAt-${weekday}`}
              name={`opensAt-${weekday}`}
              inputMode="numeric"
              maxLength={5}
              placeholder="09:00"
              defaultValue={sent ? (sent[`opensAt-${weekday}`] ?? "") : (day.opensAt ?? "")}
              {...invalid}
            />
            <label htmlFor={`closesAt-${weekday}`}>{t.closesAt}</label>
            <input
              id={`closesAt-${weekday}`}
              name={`closesAt-${weekday}`}
              inputMode="numeric"
              maxLength={5}
              placeholder="17:00"
              defaultValue={sent ? (sent[`closesAt-${weekday}`] ?? "") : (day.closesAt ?? "")}
              {...invalid}
            />
          </fieldset>
        );
      })}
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
