"use client";

import { useActionState, useState } from "react";
import type { OwnerSettings } from "@/modules/settings";
import { texts } from "@/texts/cs";
import { type AdminFormState, saveRulesAction } from "../admin-actions";
import { FormMessage } from "../form-message";

const initial: AdminFormState = { status: "idle" };
const INTERVALS = [10, 15, 20, 30, 60];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

// What the cutoff hour means, on an example (spec M-8/AK5). Hour 0 is midnight at the start of the day
// before, i.e. the end of the day two days before: "v pondělí do 24:00" for Wednesday.
function cutoffExample(hour: number): string {
  const t = texts.settings;
  return hour === 0 ? t.cutoffExampleMidnight : t.cutoffExample.replace("{hour}", String(hour));
}

// Pauses, start interval, cutoff and furthest day (spec M-8/AK3, R-02/AK5, R-03/AK3, R-05/AK5).
export function RulesForm({ rules }: { rules: OwnerSettings["rules"] }) {
  const [state, action, pending] = useActionState(saveRulesAction, initial);
  // The example follows the chosen hour right away; without JavaScript it shows the saved hour.
  const [cutoffHour, setCutoffHour] = useState(rules.cutoffHour);
  const t = texts.settings;

  return (
    <form action={action} aria-labelledby="rules-heading">
      <h2 id="rules-heading">{t.rulesHeading}</h2>
      <FormMessage state={state} />
      <p>
        <label htmlFor="travelPauseMinutes">{t.travelPause}</label>
        <input id="travelPauseMinutes" name="travelPauseMinutes" inputMode="numeric" required defaultValue={rules.travelPauseMinutes} />
      </p>
      <p>
        <label htmlFor="homePauseMinutes">{t.homePause}</label>
        <input id="homePauseMinutes" name="homePauseMinutes" inputMode="numeric" required defaultValue={rules.homePauseMinutes} />
      </p>
      <p>
        <label htmlFor="slotIntervalMinutes">{t.interval}</label>
        <select id="slotIntervalMinutes" name="slotIntervalMinutes" defaultValue={String(rules.slotIntervalMinutes)}>
          {INTERVALS.map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes} {t.intervalUnit}
            </option>
          ))}
        </select>
      </p>
      <p>
        <label htmlFor="cutoffHour">{t.cutoff}</label>
        <select
          id="cutoffHour"
          name="cutoffHour"
          aria-describedby="cutoff-example"
          value={String(cutoffHour)}
          onChange={(event) => setCutoffHour(Number(event.target.value))}
        >
          {HOURS.map((hour) => (
            <option key={hour} value={hour}>
              {hour}:00
            </option>
          ))}
        </select>
      </p>
      <p id="cutoff-example">{cutoffExample(cutoffHour)}</p>
      <p>
        <label htmlFor="maxDaysAhead">{t.maxDays}</label>
        <input id="maxDaysAhead" name="maxDaysAhead" inputMode="numeric" required defaultValue={rules.maxDaysAhead} />
      </p>
      <button type="submit" disabled={pending}>
        {t.save}
      </button>
    </form>
  );
}
