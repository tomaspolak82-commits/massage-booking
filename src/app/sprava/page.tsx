import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { AdminSection } from "./admin-section";

export default function AdminPage() {
  return (
    <main>
      <h1>{texts.admin.heading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <AdminSection />
      </Suspense>
    </main>
  );
}
