import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { BookingSection } from "./booking-section";

export default function HomePage() {
  return (
    <main>
      <h1>{texts.app.title}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <BookingSection />
      </Suspense>
    </main>
  );
}
