"use server";

import { revalidatePath } from "next/cache";
import { createService, deleteService, setServiceActive, updateService } from "@/modules/services";
import { saveContact, saveRules, saveSchedule } from "@/modules/settings";
import { type LogOperation, logError } from "@/shared/log";
import type { AdminErrorCode } from "@/texts/cs";
import { isFromThisSite } from "../request-guard";
import { sessionToken } from "../session";

// Server actions of the owner's pages (spec M-7, M-8). Every export is a public endpoint: each one refuses a
// request from another site (Z-3) and the module checks the login on the server (Z-2).

export type AdminFormState = { status: "idle" } | { status: "saved" } | { status: "error"; code: AdminErrorCode };

type Outcome = { ok: true } | { ok: false; error: AdminErrorCode };

async function run(operation: LogOperation, path: string, work: (token: string | undefined) => Promise<Outcome>): Promise<AdminFormState> {
  if (!(await isFromThisSite())) return { status: "error", code: "FOREIGN_REQUEST" };
  let result: Outcome;
  try {
    result = await work(await sessionToken());
  } catch (error) {
    logError("OPERATION_FAILED", operation, error);
    return { status: "error", code: "UNEXPECTED" };
  }
  if (!result.ok) return { status: "error", code: result.error };
  // The client page reads services and settings at request time; the owner's page shows the saved state.
  revalidatePath(path);
  return { status: "saved" };
}

const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const serviceInput = (form: FormData) => ({
  name: text(form, "name"),
  description: text(form, "description"),
  durationMinutes: text(form, "durationMinutes"),
  priceCzk: text(form, "priceCzk"),
});

export async function saveServiceAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = text(form, "serviceId");
  return run("services.manage", "/sprava/sluzby", (token) =>
    id ? updateService(token, id, serviceInput(form)) : createService(token, serviceInput(form)),
  );
}

export async function setServiceActiveAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("services.manage", "/sprava/sluzby", (token) => setServiceActive(token, text(form, "serviceId"), text(form, "active") === "true"));
}

export async function deleteServiceAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("services.manage", "/sprava/sluzby", (token) => deleteService(token, text(form, "serviceId")));
}

// Seven days, Monday first; a checked "closed" box wins over any times typed in.
export async function saveScheduleAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  const days = [1, 2, 3, 4, 5, 6, 7].map((weekday) =>
    form.get(`closed-${weekday}`) === "on"
      ? { closed: true }
      : { closed: false, opensAt: text(form, `opensAt-${weekday}`).trim(), closesAt: text(form, `closesAt-${weekday}`).trim() },
  );
  return run("settings.save", "/sprava/nastaveni", (token) => saveSchedule(token, days));
}

export async function saveRulesAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  const input = {
    travelPauseMinutes: text(form, "travelPauseMinutes"),
    homePauseMinutes: text(form, "homePauseMinutes"),
    slotIntervalMinutes: text(form, "slotIntervalMinutes"),
    cutoffHour: text(form, "cutoffHour"),
    maxDaysAhead: text(form, "maxDaysAhead"),
  };
  return run("settings.save", "/sprava/nastaveni", (token) => saveRules(token, input));
}

export async function saveContactAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("settings.save", "/sprava/nastaveni", (token) => saveContact(token, { phone: text(form, "phone") }));
}
