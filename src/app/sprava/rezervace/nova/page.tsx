import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { ManualSection } from "./manual-section";

// The owner writes a booking she agreed with the client (spec M-4). The login is read inside <Suspense>, as on the
// other owner's pages; this static segment takes precedence over the detail's [id].
export default function ManualBookingPage() {
  return (
    <main>
      <h1>{texts.admin.manual.heading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <ManualSection />
      </Suspense>
    </main>
  );
}
