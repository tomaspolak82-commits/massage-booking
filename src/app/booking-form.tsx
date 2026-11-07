"use client";

import { useActionState } from "react";
import { texts } from "@/texts/cs";
import { type BookingState, createBookingAction } from "./actions";

type Props = {
  services: { id: string; name: string }[];
  days: { value: string; label: string }[];
  times: string[];
  formToken: string;
};

const initial: BookingState = { status: "idle" };

export function BookingForm({ services, days, times, formToken }: Props) {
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
          {t.cancelContact}: <a href={`tel:${t.contactPhone.replaceAll(" ", "")}`}>{t.contactPhone}</a>
        </p>
      </section>
    );
  }

  return (
    <form action={action} aria-labelledby="booking-heading">
      <h2 id="booking-heading">{t.heading}</h2>
      {state.status === "error" && <p role="alert">{texts.errors[state.code]}</p>}
      <input type="hidden" name="formToken" value={formToken} />
      <p>
        <label htmlFor="serviceId">{t.service}</label>
        <select id="serviceId" name="serviceId" required>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.name}
            </option>
          ))}
        </select>
      </p>
      <p>
        <label htmlFor="date">{t.day}</label>
        <select id="date" name="date" required>
          {days.map((day) => (
            <option key={day.value} value={day.value}>
              {day.label}
            </option>
          ))}
        </select>
      </p>
      <p>
        <label htmlFor="time">{t.time}</label>
        <select id="time" name="time" required aria-describedby="time-hint">
          {times.map((time) => (
            <option key={time} value={time}>
              {time}
            </option>
          ))}
        </select>
      </p>
      <p id="time-hint">{t.timeHint}</p>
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
