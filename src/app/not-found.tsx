import type { Metadata } from "next";
import Link from "next/link";
import { texts } from "@/texts/cs";

// Shown for an unknown address and for notFound() (a deleted booking or client); Next.js answers with status 404.
// Replaces the English page of Next.js (spec N-4).
export const metadata: Metadata = {
  title: `${texts.notFound.title} – ${texts.app.title}`,
};

export default function NotFound() {
  const t = texts.notFound;
  return (
    <main>
      <h1>{t.title}</h1>
      <p>{t.text}</p>
      <p>
        <Link href="/">{t.back}</Link>
      </p>
    </main>
  );
}
