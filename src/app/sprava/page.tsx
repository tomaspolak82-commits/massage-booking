import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { AdminSection, type OverviewQuery } from "./admin-section";

// The view and the day travel in the address, so the overview works without JavaScript (spec M-2/AK3).
export default function AdminPage({ searchParams }: { searchParams: Promise<OverviewQuery> }) {
  return (
    <main>
      <h1>{texts.admin.heading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <AdminSection searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
