import type { OwnerViolation } from "@/modules/bookings";
import { texts } from "@/texts/cs";

export type BookingFieldName = "serviceId" | "location" | "date" | "time" | "name" | "phone" | "address" | "note";
type ServiceChoice = { id: string; name: string };

// The fields of the owner's booking form, shared by the edit (M-3/AK3) and the owner's own booking (M-4/AK1).
// `value` gives each field's starting value: the saved one, or after an error or a warning what was sent.
// An empty place chooses none, so the owner must pick it (as the client, F-2).
export function BookingFields({
  idPrefix,
  value,
  services,
}: {
  idPrefix: string;
  value: (name: BookingFieldName) => string;
  services: ServiceChoice[];
}) {
  const t = texts.admin.detail;
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <>
      <p>
        <label htmlFor={id("service")}>{t.service}</label>
        <select id={id("service")} name="serviceId" defaultValue={value("serviceId")} key={`service-${value("serviceId")}`}>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.name}
            </option>
          ))}
        </select>
      </p>
      <fieldset key={`location-${value("location")}`}>
        <legend>{t.place}</legend>
        {(["studio", "client_home"] as const).map((place) => (
          <label key={place}>
            <input type="radio" name="location" value={place} defaultChecked={value("location") === place} /> {texts.admin.places[place]}
          </label>
        ))}
      </fieldset>
      <p>
        <label htmlFor={id("date")}>{t.date}</label>
        <input id={id("date")} name="date" type="date" required defaultValue={value("date")} />
      </p>
      <p>
        <label htmlFor={id("time")}>{t.time}</label>
        <input id={id("time")} name="time" type="time" step={300} required defaultValue={value("time")} />
      </p>
      <p>
        <label htmlFor={id("name")}>{t.name}</label>
        <input id={id("name")} name="name" required maxLength={100} defaultValue={value("name")} />
      </p>
      <p>
        <label htmlFor={id("phone")}>{t.phone}</label>
        <input id={id("phone")} name="phone" type="tel" required defaultValue={value("phone")} />
      </p>
      <p>
        <label htmlFor={id("address")}>{t.address}</label>
        <input id={id("address")} name="address" maxLength={200} aria-describedby={id("address-hint")} defaultValue={value("address")} />
        <span id={id("address-hint")}>{t.addressHint}</span>
      </p>
      <p>
        <label htmlFor={id("note")}>{t.note}</label>
        <textarea id={id("note")} name="note" maxLength={500} defaultValue={value("note")} />
      </p>
    </>
  );
}

// The rules the sent values break (R-07/AK1); nothing is saved until the owner sends them again with "Přesto uložit".
export function ViolationsWarning({ heading, violations }: { heading: string; violations: OwnerViolation[] }) {
  return (
    <div role="alert" data-testid="violations">
      <p>{heading}</p>
      <ul>
        {violations.map((code) => (
          <li key={code}>{texts.violations[code]}</li>
        ))}
      </ul>
      <p>{texts.admin.detail.warningHint}</p>
    </div>
  );
}
