import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { BookingSection, type BookingQuery } from "./booking-section";

// The chosen service and day travel in the address (?sluzba=…&den=…), so picking them works without JavaScript (F-3).
export default function HomePage({ searchParams }: { searchParams: Promise<BookingQuery> }) {
  return (
    <main>
      <h1>{texts.app.title}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <BookingSection searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
