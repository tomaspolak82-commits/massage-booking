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
  // After an error the fields show what was sent (React resets the form to its default values).
  const sent = state.status === "error" ? state.values : null;
  const value = (name: keyof typeof rules) => (sent ? (sent[name] ?? "") : String(rules[name]));

  return (
    <form action={action} aria-labelledby="rules-heading">
      <h2 id="rules-heading">{t.rulesHeading}</h2>
      <FormMessage state={state} />
      <p>
        <label htmlFor="travelPauseMinutes">{t.travelPause}</label>
        <input id="travelPauseMinutes" name="travelPauseMinutes" inputMode="numeric" required defaultValue={value("travelPauseMinutes")} />
      </p>
      <p>
        <label htmlFor="homePauseMinutes">{t.homePause}</label>
        <input id="homePauseMinutes" name="homePauseMinutes" inputMode="numeric" required defaultValue={value("homePauseMinutes")} />
      </p>
      <p>
        <label htmlFor="slotIntervalMinutes">{t.interval}</label>
        {/* A select takes its default value only when it is created: a new key re-creates it with the sent value. */}
        <select key={value("slotIntervalMinutes")} id="slotIntervalMinutes" name="slotIntervalMinutes" defaultValue={value("slotIntervalMinutes")}>
          {INTERVALS.map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes} {t.intervalUnit}
            </option>
          ))}
        </select>
      </p>
      <p>
        <label htmlFor="cutoffHour">{t.cutoff}</label>
        {/* Not a controlled select: the form reset after an error would put back the saved hour while the example
            kept the chosen one. Same re-creation by key as the interval; the state only drives the example. */}
        <select
          key={value("cutoffHour")}
          id="cutoffHour"
          name="cutoffHour"
          aria-describedby="cutoff-example"
          defaultValue={value("cutoffHour")}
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
        <input id="maxDaysAhead" name="maxDaysAhead" inputMode="numeric" required defaultValue={value("maxDaysAhead")} />
      </p>
      <p>
        <label htmlFor="maxBookingsPerPhone">{t.maxBookingsPerPhone}</label>
        <input id="maxBookingsPerPhone" name="maxBookingsPerPhone" inputMode="numeric" required defaultValue={value("maxBookingsPerPhone")} />
      </p>
      <button type="submit" disabled={pending}>
        {t.save}
      </button>
    </form>
  );
}
