import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { requestableTimes } from "@/modules/bookings";
import { listActiveServices } from "@/modules/services";
import { texts } from "@/texts/cs";
import { BookingForm } from "./booking-form";
import { formatDay } from "./format";

// Read at request time: services from the database, today's date and a new form token (spec F-1, F-6/AK3).
export async function BookingSection() {
  await connection();
  const services = await listActiveServices();
  if (!services.ok || services.data.length === 0) return <p>{texts.booking.noServices}</p>;
  const { days, times } = requestableTimes(new Date());

  return (
    <>
      <section aria-labelledby="services-heading">
        <h2 id="services-heading">{texts.booking.servicesHeading}</h2>
        <ul>
          {services.data.map((service) => (
            <li key={service.id} data-testid="service">
              <h3>{service.name}</h3>
              <p>{service.description}</p>
              <p>
                {service.durationMinutes} {texts.booking.minutes} · {service.priceCzk} {texts.booking.currency}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <BookingForm
        services={services.data.map(({ id, name }) => ({ id, name }))}
        days={days.map((value) => ({ value, label: formatDay(value) }))}
        times={times}
        formToken={randomUUID()}
      />
    </>
  );
}
