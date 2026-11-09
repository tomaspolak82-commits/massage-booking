import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { DetailSection } from "./detail-section";

// Detail of one booking (spec M-3). The ID in the address is request data, read inside <Suspense>
// (docs/decisions.md, Next.js 16.4.5, page with a parameter in the address).
export default function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main>
      <h1>{texts.admin.detail.heading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <DetailSection params={params} />
      </Suspense>
    </main>
  );
}
