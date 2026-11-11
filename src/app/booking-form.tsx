"use client";

import { useActionState, useState } from "react";
import { texts } from "@/texts/cs";
import { type BookingState, createBookingAction } from "./actions";
import { type AltchaState, AltchaWidget } from "./altcha-widget";

export type Place = "studio" | "client_home";

type Props = {
  serviceId: string;
  place: Place;
  date: string;
  times: string[];
  formToken: string;
  // Read with the page, so an error can show it even when the database is down (plan phase 5, T5).
  contactPhone: string;
};

const initial: BookingState = { status: "idle" };
const telLink = (phone: string) => `tel:${phone.replaceAll(" ", "")}`;

// Only free times of the chosen place are offered (F-2, F-3); the server checks them again when the form is sent.
export function BookingForm({ serviceId, place, date, times, formToken, contactPhone }: Props) {
  const [state, action, pending] = useActionState(createBookingAction, initial);
  const [altcha, setAltcha] = useState<AltchaState>("unverified");
  const t = texts.booking;

  if (state.status === "saved") {
    const { summary } = state;
    return (
      <section aria-labelledby="confirmation-heading" data-testid="confirmation">
        <h2 id="confirmation-heading">{t.confirmationHeading}</h2>
        {/* What happens next, first and in a tinted box, so the client does not have to look for it (Tomáš 2026-11-11). */}
        <p className="rounded-control border border-line bg-pending px-4 py-3 font-semibold">{t.pending}</p>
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
        <p>
          {t.cancelContact}: <a href={telLink(contactPhone)}>{contactPhone}</a>
        </p>
      </section>
    );
  }

  if (times.length === 0) return <p>{t.noFreeTime}</p>;

  // After an error the fields keep what the client sent (F-4/AK2): React resets the form to these defaults.
  const sent = state.status === "error" ? state.values : undefined;
  const verifying = altcha === "verifying";

  return (
    <form action={action} aria-label={t.heading}>
      {state.status === "error" && (
        <p role="alert">
          {texts.errors[state.code]} {t.errorContact}: <a href={telLink(contactPhone)}>{contactPhone}</a>
        </p>
      )}
      <noscript>
        <p>
          {t.noScript}: <a href={telLink(contactPhone)}>{contactPhone}</a>
        </p>
      </noscript>
      <input type="hidden" name="formToken" value={formToken} />
      <input type="hidden" name="serviceId" value={serviceId} />
      <input type="hidden" name="location" value={place} />
      <input type="hidden" name="date" value={date} />
      <fieldset>
        <legend>{t.time}</legend>
        {times.map((time) => (
          <label key={time}>
            <input type="radio" name="time" value={time} required defaultChecked={sent?.time === time} /> {time}
          </label>
        ))}
      </fieldset>
      <p>
        <label htmlFor="name">{t.name}</label>
        <input id="name" name="name" autoComplete="name" required maxLength={100} defaultValue={sent?.name} />
      </p>
      <p>
        <label htmlFor="phone">{t.phone}</label>
        <input id="phone" name="phone" type="tel" autoComplete="tel" required aria-describedby="phone-hint" defaultValue={sent?.phone} />
        <small id="phone-hint">{t.phoneHint}</small>
      </p>
      {/* Only at the client's place: at ours the address is neither shown nor saved (F-4/AK1). */}
      {place === "client_home" && (
        <p>
          <label htmlFor="address">{t.address}</label>
          <input
            id="address"
            name="address"
            autoComplete="street-address"
            required
            minLength={5}
            maxLength={200}
            aria-describedby="address-hint"
            defaultValue={sent?.address}
          />
          <small id="address-hint">{t.addressHint}</small>
        </p>
      )}
      <p>
        <label htmlFor="note">{t.note}</label>
        <textarea id="note" name="note" maxLength={500} rows={3} defaultValue={sent?.note} />
      </p>
      <AltchaWidget onStateChange={setAltcha} />
      <p aria-live="polite">
        {verifying && t.verifying}
        {altcha === "error" && t.verifyFailed}
      </p>
      <button type="submit" className="w-full max-w-none border-berry bg-berry text-paper hover:border-berry-dark hover:bg-berry-dark disabled:border-line disabled:bg-cancelled disabled:text-ink" disabled={pending || verifying}>
        {pending ? t.sending : t.submit}
      </button>
    </form>
  );
}
