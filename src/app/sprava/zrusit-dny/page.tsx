import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { CancelRangeSection } from "./cancel-range-section";

// The owner cancels every booking of one or more days, e.g. when she is ill (spec M-12). The login is read inside
// <Suspense>, as on the other owner's pages.
export default function CancelRangePage() {
  return (
    <main>
      <h1>{texts.admin.cancelRange.pageHeading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <CancelRangeSection />
      </Suspense>
    </main>
  );
}
