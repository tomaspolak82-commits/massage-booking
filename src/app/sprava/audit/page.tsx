import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { type AuditQuery, AuditSection } from "./audit-section";

// The owner's audit list (spec M-9, L-3/AK1). The filter and the page travel in the address, so it works without
// JavaScript. The login is read inside <Suspense>, as on the other owner's pages.
export default function AuditPage({ searchParams }: { searchParams: Promise<AuditQuery> }) {
  return (
    <main>
      <h1>{texts.audit.heading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <AuditSection searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
