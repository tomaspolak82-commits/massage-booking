"use client";

import { useActionState } from "react";
import { texts } from "@/texts/cs";
import { type BookingState, createBookingAction } from "./actions";

type Props = {
  serviceId: string;
  date: string;
  times: string[];
  formToken: string;
};

const initial: BookingState = { status: "idle" };

// Only free times are offered (F-3); the server checks them again when the form is sent (R-01 to R-05).
export function BookingForm({ serviceId, date, times, formToken }: Props) {
  const [state, action, pending] = useActionState(createBookingAction, initial);
  const t = texts.booking;

  if (state.status === "saved") {
    const { summary } = state;
    return (
      <section aria-labelledby="confirmation-heading" data-testid="confirmation">
        <h2 id="confirmation-heading">{t.confirmationHeading}</h2>
        <dl>
          <dt>{t.summary.service}</dt>
          <dd>{summary.serviceName}</dd>
          <dt>{t.summary.when}</dt>
          <dd>{summary.when}</dd>
          <dt>{t.summary.name}</dt>
          <dd>{summary.name}</dd>
          <dt>{t.summary.phone}</dt>
          <dd>{summary.phone}</dd>
        </dl>
        <p>{t.pending}</p>
        <p>
          {t.cancelContact}: <a href={`tel:${state.contactPhone.replaceAll(" ", "")}`}>{state.contactPhone}</a>
        </p>
      </section>
    );
  }

  if (times.length === 0) return <p>{t.noFreeTime}</p>;

  return (
    <form action={action} aria-label={t.heading}>
      {state.status === "error" && <p role="alert">{texts.errors[state.code]}</p>}
      <input type="hidden" name="formToken" value={formToken} />
      <input type="hidden" name="serviceId" value={serviceId} />
      {/* Until step 6 of phase 5 brings the choice of place, the form books at our place, as the offer does. */}
      <input type="hidden" name="location" value="studio" />
      <input type="hidden" name="date" value={date} />
      <fieldset>
        <legend>{t.time}</legend>
        {times.map((time) => (
          <label key={time}>
            <input type="radio" name="time" value={time} required /> {time}
          </label>
        ))}
      </fieldset>
      <p>
        <label htmlFor="name">{t.name}</label>
        <input id="name" name="name" autoComplete="name" required maxLength={100} />
      </p>
      <p>
        <label htmlFor="phone">{t.phone}</label>
        <input id="phone" name="phone" type="tel" autoComplete="tel" required />
      </p>
      <button type="submit" disabled={pending}>
        {pending ? t.sending : t.submit}
      </button>
    </form>
  );
}
