import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { ClientsSection } from "./clients-section";

// The card file (spec M-6/AK3): every client, alphabetically, each with a link to the card.
export default function ClientsPage() {
  return (
    <main>
      <h1>{texts.admin.clients.heading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <ClientsSection />
      </Suspense>
    </main>
  );
}
