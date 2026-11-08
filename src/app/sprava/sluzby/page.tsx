import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { ServicesSection } from "./services-section";

export default function ServicesPage() {
  return (
    <main>
      <h1>{texts.services.heading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <ServicesSection />
      </Suspense>
    </main>
  );
}
