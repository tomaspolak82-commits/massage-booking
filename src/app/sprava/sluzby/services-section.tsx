import { listAllServices } from "@/modules/services";
import { texts } from "@/texts/cs";
import { AdminNav } from "../admin-nav";
import { LoginForm } from "../login-form";
import { sessionToken } from "../../session";
import { ServiceActions } from "./service-actions";
import { ServiceForm } from "./service-form";

// The catalogue with all services, also inactive ones (spec M-7). Loaded only with a valid login (Z-2).
export async function ServicesSection() {
  const services = await listAllServices(await sessionToken());
  if (!services.ok) return <LoginForm />;
  const t = texts.services;

  return (
    <>
      <AdminNav />
      <section aria-labelledby="new-service-heading">
        <h2 id="new-service-heading">{t.newHeading}</h2>
        <ServiceForm />
      </section>
      {services.data.length === 0 ? (
        <p>{t.empty}</p>
      ) : (
        services.data.map((service) => (
          <section key={service.id} aria-label={service.name} data-testid="managed-service">
            <h2>{service.name}</h2>
            <p>{service.active ? t.active : t.inactive}</p>
            {/* key: after a save the form starts again from the stored values */}
            <ServiceForm key={JSON.stringify(service)} service={service} />
            <ServiceActions service={service} />
          </section>
        ))
      )}
    </>
  );
}
