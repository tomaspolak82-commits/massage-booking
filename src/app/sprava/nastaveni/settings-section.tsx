import { getOwnerSettings } from "@/modules/settings";
import { AdminNav } from "../admin-nav";
import { LoginForm } from "../login-form";
import { sessionToken } from "../../session";
import { ContactForm } from "./contact-form";
import { RulesForm } from "./rules-form";
import { ScheduleForm } from "./schedule-form";

// Schedule, booking rules and contact phone (spec M-8, ch. 8). Loaded only with a valid login (Z-2).
export async function SettingsSection() {
  const settings = await getOwnerSettings(await sessionToken());
  if (!settings.ok) return <LoginForm />;
  const { schedule, rules, contactPhone } = settings.data;
  // No key from the values: a new key would rebuild the form after a save and drop its "Uloženo." message.
  return (
    <>
      <AdminNav />
      <ScheduleForm schedule={schedule} />
      <RulesForm rules={rules} />
      <ContactForm phone={contactPhone} />
    </>
  );
}
