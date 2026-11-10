import Link from "next/link";
import { clientList } from "@/modules/clients";
import { texts } from "@/texts/cs";
import { sessionToken } from "../../session";
import { AdminNav } from "../admin-nav";
import { LoginForm } from "../login-form";

// The whole list in Czech alphabetical order, no search and no paging (M-6/AK3, question 88). Loaded only with a
// valid login (Z-2, M-6/AK7).
export async function ClientsSection() {
  const clients = await clientList(await sessionToken());
  if (!clients.ok) return <LoginForm />;
  const t = texts.admin.clients;

  return (
    <>
      <AdminNav />
      <p>{t.intro}</p>
      {clients.data.length === 0 ? (
        <p>{t.empty}</p>
      ) : (
        <ul data-testid="client-list">
          {clients.data.map((client) => (
            <li key={client.id}>
              <Link href={`/sprava/klienti/${client.id}`}>{client.name}</Link> · {client.phone}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
