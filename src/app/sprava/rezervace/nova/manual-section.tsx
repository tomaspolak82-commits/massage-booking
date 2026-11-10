import { randomUUID } from "node:crypto";
import Link from "next/link";
import { clientChoices } from "@/modules/clients";
import { listAllServices } from "@/modules/services";
import { texts } from "@/texts/cs";
import { sessionToken } from "../../../session";
import { AdminNav } from "../../admin-nav";
import { LoginForm } from "../../login-form";
import { ManualForm } from "./manual-form";

// The module checks the login on the server (Z-2). Only active services are offered. Every page load gets a new form
// token, so sending the same form twice saves one booking (M-4/AK1).
export async function ManualSection() {
  const services = await listAllServices(await sessionToken());
  if (!services.ok) return <LoginForm />;
  const choices = services.data.filter((service) => service.active).map(({ id, name }) => ({ id, name }));
  // Every client of the card file; the ones with the same phone or name come after sending (M-6/AK6).
  const found = await clientChoices(await sessionToken(), []);
  if (!found.ok) return <LoginForm />;

  return (
    <>
      <AdminNav />
      <p>
        <Link href="/sprava">{texts.admin.detail.back}</Link>
      </p>
      <p>{texts.admin.manual.intro}</p>
      <ManualForm services={choices} formToken={randomUUID()} clients={found.data.clients} />
    </>
  );
}
