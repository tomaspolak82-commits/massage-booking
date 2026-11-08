"use client";

import { useActionState } from "react";
import type { OwnerSettings } from "@/modules/settings";
import { texts } from "@/texts/cs";
import { type AdminFormState, saveScheduleAction } from "../admin-actions";
import { FormMessage } from "../form-message";

const initial: AdminFormState = { status: "idle" };

// Working hours of all seven days, saved at once (spec M-8/AK1–2). Times are text fields, because a time
// field in the browser cannot hold 24:00; the server checks the format, the 5-minute step and the order.
export function ScheduleForm({ schedule }: { schedule: OwnerSettings["schedule"] }) {
  const [state, action, pending] = useActionState(saveScheduleAction, initial);
  const t = texts.settings;

  return (
    <form action={action} aria-labelledby="schedule-heading">
      <h2 id="schedule-heading">{t.scheduleHeading}</h2>
      <p>{t.scheduleHint}</p>
      <FormMessage state={state} />
      {schedule.map((day, index) => {
        const weekday = index + 1;
        const name = t.weekdays[index];
        return (
          <fieldset key={weekday}>
            <legend>{name}</legend>
            <label>
              <input type="checkbox" name={`closed-${weekday}`} defaultChecked={day === null} /> {t.closed}
            </label>
            <label htmlFor={`opensAt-${weekday}`}>{t.opensAt}</label>
            <input id={`opensAt-${weekday}`} name={`opensAt-${weekday}`} inputMode="numeric" maxLength={5} placeholder="09:00" defaultValue={day?.opensAt ?? ""} />
            <label htmlFor={`closesAt-${weekday}`}>{t.closesAt}</label>
            <input id={`closesAt-${weekday}`} name={`closesAt-${weekday}`} inputMode="numeric" maxLength={5} placeholder="17:00" defaultValue={day?.closesAt ?? ""} />
          </fieldset>
        );
      })}
      <button type="submit" disabled={pending}>
        {t.save}
      </button>
    </form>
  );
}
