import { randomUUID } from "node:crypto";
import Image from "next/image";
import { bookingOptions } from "@/modules/bookings";
import { listActiveServices } from "@/modules/services";
import { getContactPhone } from "@/modules/settings";
import { texts } from "@/texts/cs";
import { BookingForm, type Place } from "./booking-form";
import { formatDay } from "./format";
import servicePhoto from "./photos/service-back-massage.jpg";

export type BookingQuery = { sluzba?: string | string[]; den?: string | string[]; misto?: string | string[] };
const single = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const PLACES: readonly Place[] = ["studio", "client_home"];
const isPlace = (value: string | undefined): value is Place => PLACES.some((place) => place === value);

// Read at request time: services, the free times of the chosen place and day, the contact phone and a new form token
// (spec F-1 to F-3, F-6/AK3).
export async function BookingSection({ searchParams }: { searchParams: Promise<BookingQuery> }) {
  const query = await searchParams;
  const services = await listActiveServices();
  if (!services.ok || services.data.length === 0) return <p>{texts.booking.noServices}</p>;

  const wanted = single(query.sluzba);
  const service = services.data.find((s) => s.id === wanted) ?? services.data[0];
  // No place chosen yet (F-2/AK1, question 51): no times are offered. The offer for our place is read only for the
  // list of days, which does not depend on the place; its times are not used and never leave the server.
  const wantedPlace = single(query.misto);
  const place = isPlace(wantedPlace) ? wantedPlace : undefined;
  const options = await bookingOptions(service.id, place ?? "studio", single(query.den), new Date());
  if (!options.ok) return <p>{texts.booking.noServices}</p>;
  const { days, date, times } = options.data;
  const contact = await getContactPhone();
  if (!contact.ok) return <p>{texts.booking.noServices}</p>; // never: the migration inserts the row
  const t = texts.booking;

  return (
    <>
      <section aria-labelledby="services-heading">
        <Image src={servicePhoto} alt={texts.app.servicePhoto} sizes="(min-width: 56rem) 20rem, 100vw" />
        <h2 id="services-heading">{t.servicesHeading}</h2>
        <ul>
          {services.data.map((s) => (
            <li key={s.id} data-testid="service">
              <h3>{s.name}</h3>
              <p>{s.description}</p>
              <p className="inline-block rounded-control bg-blush px-3 py-1 font-semibold text-berry-dark">
                {s.durationMinutes} {t.minutes} · {s.priceCzk} {t.currency}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="booking-heading">
        <h2 id="booking-heading">{t.heading}</h2>
        {/* Choosing the place, service and day reloads the page with them in the address; works without JavaScript. */}
        <form method="get" action="/">
          <fieldset>
            <legend>{t.place}</legend>
            {PLACES.map((p) => (
              <label key={p}>
                <input type="radio" name="misto" value={p} required defaultChecked={p === place} /> {t.places[p]}
              </label>
            ))}
          </fieldset>
          <p>
            <label htmlFor="sluzba">{t.service}</label>
            <select id="sluzba" name="sluzba" defaultValue={service.id}>
              {services.data.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </p>
          <p>
            <label htmlFor="den">{t.day}</label>
            <select id="den" name="den" defaultValue={date}>
              {days.map((day) => (
                <option key={day} value={day}>
                  {formatDay(day)}
                </option>
              ))}
            </select>
          </p>
          <button type="submit" className="border-night bg-night text-paper hover:bg-paper hover:text-night">{t.showTimes}</button>
        </form>
        {/* key: a new place, day or service starts a fresh form (no stale error or chosen time). */}
        {place ? (
          <BookingForm
            key={`${service.id}/${place}/${date}`}
            serviceId={service.id}
            place={place}
            date={date}
            times={times}
            formToken={randomUUID()}
            contactPhone={contact.data}
          />
        ) : (
          <p>{t.choosePlace}</p>
        )}
      </section>
    </>
  );
}
