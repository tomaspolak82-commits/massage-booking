import Image from "next/image";
import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { BookingSection, type BookingQuery } from "./booking-section";
import heroPhoto from "./photos/hero-oil-candle.jpg";

// The chosen service and day travel in the address (?sluzba=…&den=…), so picking them works without JavaScript (F-3).
// The client's page has its own look (N-5, Tomáš's draft 2026-11-11): a band with a photo on top, then the service
// and the booking form side by side on wider screens. The owner's pages keep the plain look (question 103).
export default function HomePage({ searchParams }: { searchParams: Promise<BookingQuery> }) {
  return (
    <>
      <header data-look="hero">
        {/* Decoration only (N-5/AK1): empty alt, the text lies on a dark shade over the photo. */}
        <Image src={heroPhoto} alt="" fill preload sizes="100vw" className="object-cover" />
        <div>
          <h1>{texts.app.title}</h1>
          <p>{texts.app.subtitle}</p>
        </div>
      </header>
      <main data-look="client">
        <Suspense fallback={<p>{texts.app.loading}</p>}>
          <BookingSection searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
