import { randomUUID } from "node:crypto";
import { bookingOptions } from "@/modules/bookings";
import { listActiveServices } from "@/modules/services";
import { texts } from "@/texts/cs";
import { BookingForm } from "./booking-form";
import { formatDay } from "./format";

export type BookingQuery = { sluzba?: string | string[]; den?: string | string[] };
const single = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const STUDIO = "studio";

// Read at request time: services, the free times of the chosen day and a new form token (spec F-1, F-3, F-6/AK3).
export async function BookingSection({ searchParams }: { searchParams: Promise<BookingQuery> }) {
  const query = await searchParams;
  const services = await listActiveServices();
  if (!services.ok || services.data.length === 0) return <p>{texts.booking.noServices}</p>;

  const wanted = single(query.sluzba);
  const service = services.data.find((s) => s.id === wanted) ?? services.data[0];
  // Until the client form gets the choice of place (plan phase 5, step 6), the offer is for our place.
  const options = await bookingOptions(service.id, STUDIO, single(query.den), new Date());
  if (!options.ok) return <p>{texts.booking.noServices}</p>;
  const { days, date, times } = options.data;
  const t = texts.booking;

  return (
    <>
      <section aria-labelledby="services-heading">
        <h2 id="services-heading">{t.servicesHeading}</h2>
        <ul>
          {services.data.map((s) => (
            <li key={s.id} data-testid="service">
              <h3>{s.name}</h3>
              <p>{s.description}</p>
              <p>
                {s.durationMinutes} {t.minutes} · {s.priceCzk} {t.currency}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="booking-heading">
        <h2 id="booking-heading">{t.heading}</h2>
        {/* Choosing the service and day reloads the page with them in the address; works without JavaScript. */}
        <form method="get" action="/">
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
          <button type="submit">{t.showTimes}</button>
        </form>
        {/* key: a new day or service starts a fresh form (no stale error or chosen time). */}
        <BookingForm key={`${service.id}/${date}`} serviceId={service.id} date={date} times={times} formToken={randomUUID()} />
      </section>
    </>
  );
}
