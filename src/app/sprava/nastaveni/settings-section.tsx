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
  // key: after a save each form starts again from the stored values
  return (
    <>
      <AdminNav />
      <ScheduleForm key={JSON.stringify(schedule)} schedule={schedule} />
      <RulesForm key={JSON.stringify(rules)} rules={rules} />
      <ContactForm key={contactPhone} phone={contactPhone} />
    </>
  );
}
