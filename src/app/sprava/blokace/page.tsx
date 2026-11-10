import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { BlocksSection } from "./blocks-section";

// The owner's blocked times (spec M-5, R-14). The login is read inside <Suspense>, as on the other owner's pages.
export default function BlocksPage() {
  return (
    <main>
      <h1>{texts.admin.blocks.heading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <BlocksSection />
      </Suspense>
    </main>
  );
}
