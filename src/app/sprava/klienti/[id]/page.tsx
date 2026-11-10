import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { CardSection } from "./card-section";

// The card of one client (spec M-6/AK4, AK5). The ID in the address is request data, read inside <Suspense>
// (docs/decisions.md, Next.js 16.4.5, page with a parameter in the address).
export default function ClientCardPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main>
      <h1>{texts.admin.clients.cardHeading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <CardSection params={params} />
      </Suspense>
    </main>
  );
}
