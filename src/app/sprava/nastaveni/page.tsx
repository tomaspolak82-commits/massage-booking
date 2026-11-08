import { Suspense } from "react";
import { texts } from "@/texts/cs";
import { SettingsSection } from "./settings-section";

export default function SettingsPage() {
  return (
    <main>
      <h1>{texts.settings.heading}</h1>
      <Suspense fallback={<p>{texts.app.loading}</p>}>
        <SettingsSection />
      </Suspense>
    </main>
  );
}
