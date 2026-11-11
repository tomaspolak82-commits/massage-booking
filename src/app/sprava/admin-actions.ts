"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  type AffectedBooking,
  addBlock,
  assignClient,
  cancelBooking,
  cancelRange,
  confirmBooking,
  createManualBooking,
  deleteBooking,
  deleteRange,
  type OwnerViolation,
  removeBlock,
  saveSchedule,
  updateBooking,
} from "@/modules/bookings";
import { addNote, deleteClient, deleteNote, updateClient, updateNote } from "@/modules/clients";
import { createService, deleteService, setServiceActive, updateService } from "@/modules/services";
import { checkSchedule, type ScheduleDayError, saveContact, saveRules } from "@/modules/settings";
import { type LogOperation, logError } from "@/shared/log";
import type { AdminErrorCode } from "@/texts/cs";
import { isFromThisSite } from "../request-guard";
import { sessionToken } from "../session";

// Server actions of the owner's pages (spec M-7, M-8). Every export is a public endpoint: each one refuses a
// request from another site (Z-3) and the module checks the login on the server (Z-2).

// Wrong days of the schedule, by ISO weekday (spec M-8/AK2).
type DayErrors = Partial<Record<number, ScheduleDayError>>;

// After an error the form shows what was sent, not the saved values: React resets a form after its action
// and puts back each field's default value (react.dev, useActionState, "preserving form values").
export type AdminFormState =
  | { status: "idle" }
  // After cancelling days of illness the page lists the clients to call (M-12/AK1).
  // Deleting cancelled bookings of days also lists the ones that are not cancelled and stay (M-12/AK3).
  | { status: "saved"; done?: AffectedBooking[]; kept?: AffectedBooking[] }
  | { status: "error"; code: AdminErrorCode; values: Record<string, string>; days?: DayErrors }
  // A change that breaks a rule the owner may break, or a block over bookings: nothing is saved yet, the form asks
  // (R-07/AK1, R-14/AK1, plan phase 6, T3).
  // With `clients`, the owner's own booking found cards with the same phone or name: the form offers them and sends
  // `clientChecked` back with the choice (spec M-6/AK6).
  | {
      status: "confirm";
      violations: OwnerViolation[];
      affected?: AffectedBooking[];
      kept?: AffectedBooking[];
      // How many notes go with a deleted client (M-6/AK8).
      noteCount?: number;
      fingerprint: string;
      values: Record<string, string>;
      clients?: { suggested: string[]; checked: string };
    };

type Confirmation = { violations: OwnerViolation[]; affected?: AffectedBooking[]; kept?: AffectedBooking[]; noteCount?: number; fingerprint: string; clients?: { suggested: string[]; checked: string } };
type Outcome = { ok: true; confirm?: Confirmation; done?: AffectedBooking[]; kept?: AffectedBooking[] } | { ok: false; error: AdminErrorCode; days?: DayErrors };

// Fields as sent; React's own hidden fields (names starting with "$") are left out.
function sentValues(form: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [name, value] of form) if (typeof value === "string" && !name.startsWith("$")) values[name] = value;
  return values;
}

async function run(
  operation: LogOperation,
  path: string,
  form: FormData,
  work: (token: string | undefined) => Promise<Outcome>,
): Promise<AdminFormState> {
  const values = sentValues(form);
  if (!(await isFromThisSite())) return { status: "error", code: "FOREIGN_REQUEST", values };
  let result: Outcome;
  try {
    result = await work(await sessionToken());
  } catch (error) {
    logError("OPERATION_FAILED", operation, error);
    return { status: "error", code: "UNEXPECTED", values };
  }
  if (!result.ok) return { status: "error", code: result.error, values, days: result.days };
  if (result.confirm) return { status: "confirm", ...result.confirm, values };
  // The client page reads services and settings at request time; the owner's page shows the saved state.
  revalidatePath(path);
  return { status: "saved", done: result.done, kept: result.kept };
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
  return run("services.manage", "/sprava/sluzby", form, (token) =>
    id ? updateService(token, id, serviceInput(form)) : createService(token, serviceInput(form)),
  );
}

export async function setServiceActiveAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("services.manage", "/sprava/sluzby", form, (token) =>
    setServiceActive(token, text(form, "serviceId"), text(form, "active") === "true"),
  );
}

export async function deleteServiceAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("services.manage", "/sprava/sluzby", form, (token) => deleteService(token, text(form, "serviceId")));
}

// Seven days, Monday first. Times go along also for a closed day, which keeps them (spec M-8/AK6).
// When the module refuses a day (after checking the login, Z-2), every wrong day is named, so the page can say
// what is wrong at each of them (M-8/AK2). Bookings left outside the new hours make the form ask first (M-10/AK1).
const DAY_ERRORS = new Set<AdminErrorCode>(["DAY_TIMES_MISSING", "DAY_TIME_FORMAT", "CLOSES_BEFORE_OPENS"]);
export async function saveScheduleAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  const days = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    closed: form.get(`closed-${weekday}`) === "on",
    opensAt: text(form, `opensAt-${weekday}`),
    closesAt: text(form, `closesAt-${weekday}`),
  }));
  return run("settings.save", "/sprava/nastaveni", form, async (token): Promise<Outcome> => {
    const saved = await saveSchedule(token, days, form.get("confirm") ?? undefined);
    if (saved.ok && saved.data) {
      return { ok: true, confirm: { violations: [], affected: saved.data.affected, fingerprint: saved.data.fingerprint } };
    }
    if (saved.ok) bookingPages();
    if (saved.ok || !DAY_ERRORS.has(saved.error)) return saved;
    const problems = checkSchedule(days);
    if (!problems.ok) return problems;
    const byDay: DayErrors = Object.fromEntries(problems.data.map(({ weekday, error }) => [weekday, error]));
    return { ok: false, error: "SCHEDULE_DAYS", days: byDay };
  });
}

export async function saveRulesAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  const input = {
    travelPauseMinutes: text(form, "travelPauseMinutes"),
    homePauseMinutes: text(form, "homePauseMinutes"),
    slotIntervalMinutes: text(form, "slotIntervalMinutes"),
    cutoffHour: text(form, "cutoffHour"),
    maxDaysAhead: text(form, "maxDaysAhead"),
    maxBookingsPerPhone: text(form, "maxBookingsPerPhone"),
  };
  return run("settings.save", "/sprava/nastaveni", form, (token) => saveRules(token, input));
}

export async function saveContactAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("settings.save", "/sprava/nastaveni", form, (token) => saveContact(token, { phone: text(form, "phone") }));
}

// Detail of a booking (spec M-3). The version of the shown booking goes along (M-3/AK8). Whatever the result, the
// owner's pages are read again, so after a refusal (changed meanwhile, already cancelled) the page shows the real state.
const bookingPages = () => revalidatePath("/sprava", "layout");

export async function confirmFromDetailAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("bookings.manage", "/sprava", form, async (token) => {
    const result = await confirmBooking(token, text(form, "bookingId"), Number(text(form, "version")), text(form, "client"));
    bookingPages();
    return result;
  });
}

export async function cancelBookingAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("bookings.manage", "/sprava", form, async (token) => {
    const result = await cancelBooking(token, {
      bookingId: text(form, "bookingId"),
      version: text(form, "version"),
      cancelledBy: form.get("cancelledBy") ?? undefined,
    });
    bookingPages();
    return result;
  });
}

// The fields of the owner's booking form (BookingFields): the edit and the owner's own booking send the same ones.
const bookingFields = (form: FormData) => ({
  serviceId: form.get("serviceId"),
  location: form.get("location"),
  date: form.get("date"),
  time: form.get("time"),
  name: form.get("name"),
  phone: form.get("phone"),
  address: form.get("address"),
  note: form.get("note"),
});

export async function updateBookingAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("bookings.manage", "/sprava", form, async (token): Promise<Outcome> => {
    const result = await updateBooking(token, {
      bookingId: text(form, "bookingId"),
      version: text(form, "version"),
      confirm: form.get("confirm") ?? undefined,
      fields: bookingFields(form),
    });
    bookingPages();
    if (!result.ok) return result;
    if (result.data.status === "needs_confirmation") {
      return { ok: true, confirm: { violations: result.data.violations, fingerprint: result.data.fingerprint } };
    }
    return { ok: true };
  });
}

// The owner's own booking (spec M-4/AK1). After saving, the page goes to the booking's detail. redirect() throws to
// do that, so it is called after run(), outside its try (Next.js 16.4.5 docs, redirect: "outside the try block").
export async function createManualBookingAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  const saved = { bookingId: "" };
  const state = await run("bookings.manage", "/sprava", form, async (token): Promise<Outcome> => {
    const result = await createManualBooking(token, {
      confirm: form.get("confirm") ?? undefined,
      fields: { ...bookingFields(form), formToken: form.get("formToken") },
      client: text(form, "client"),
      clientChecked: form.get("clientChecked") ?? undefined,
    });
    if (!result.ok) return result;
    if (result.data.status === "needs_confirmation") {
      return { ok: true, confirm: { violations: result.data.violations, fingerprint: result.data.fingerprint } };
    }
    if (result.data.status === "needs_client") {
      // The warnings already confirmed stay confirmed: their fingerprint goes back with the choice.
      const clients = { suggested: result.data.suggested, checked: result.data.checked };
      return { ok: true, confirm: { violations: [], fingerprint: text(form, "confirm"), clients } };
    }
    saved.bookingId = result.data.bookingId;
    bookingPages();
    return { ok: true };
  });
  if (state.status === "saved" && saved.bookingId) redirect(`/sprava/rezervace/${saved.bookingId}`);
  return state;
}

// Blocks (spec M-5/AK1, R-14/AK1). "Celý den" is a checkbox: the times are sent only for part of a day.
export async function addBlockAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  const wholeDay = form.get("wholeDay") === "on";
  const block = wholeDay
    ? { date: text(form, "date"), wholeDay }
    : { date: text(form, "date"), wholeDay, from: text(form, "from"), to: text(form, "to") };
  return run("bookings.manage", "/sprava", form, async (token): Promise<Outcome> => {
    const result = await addBlock(token, { confirm: form.get("confirm") ?? undefined, block });
    bookingPages();
    if (!result.ok) return result;
    if (result.data.status === "needs_confirmation") {
      return { ok: true, confirm: { violations: [], affected: result.data.affected, fingerprint: result.data.fingerprint } };
    }
    return { ok: true };
  });
}

export async function removeBlockAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("bookings.manage", "/sprava", form, async (token) => {
    const result = await removeBlock(token, text(form, "blockId"));
    bookingPages();
    return result;
  });
}

// Deleting a booking for good (spec M-11/AK1): the first sending asks, "Smazat natrvalo" sends the server's
// fingerprint back. The deleted booking has no detail any more, so the page goes to the overview (redirect() after
// run(), outside its try, as for the owner's own booking).
export async function deleteBookingAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  const state = await run("bookings.manage", "/sprava", form, async (token): Promise<Outcome> => {
    const result = await deleteBooking(token, {
      bookingId: text(form, "bookingId"),
      version: text(form, "version"),
      confirm: form.get("confirm") ?? undefined,
    });
    bookingPages();
    if (!result.ok) return result;
    if (result.data.status === "needs_confirmation") return { ok: true, confirm: { violations: [], fingerprint: result.data.fingerprint } };
    return { ok: true };
  });
  if (state.status === "saved") redirect("/sprava");
  return state;
}

// Cancelling every booking of one or more days (spec M-12): the first sending lists them, "Zrušit vše" sends the
// server's fingerprint back; afterwards the page lists the clients to call.
export async function cancelRangeAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("bookings.manage", "/sprava", form, async (token): Promise<Outcome> => {
    const result = await cancelRange(token, { confirm: form.get("confirm") ?? undefined, range: { from: text(form, "from"), to: text(form, "to") } });
    bookingPages();
    if (!result.ok) return result;
    if (result.data.status === "needs_confirmation") {
      return { ok: true, confirm: { violations: [], affected: result.data.affected, fingerprint: result.data.fingerprint } };
    }
    return { ok: true, done: result.data.cancelled };
  });
}

// Deleting for good the cancelled bookings of one or more days (spec M-12/AK3, AK4): the first sending lists them and
// the bookings of the days that are not cancelled; "Smazat natrvalo" sends the server's fingerprint back.
export async function deleteRangeAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("bookings.manage", "/sprava", form, async (token): Promise<Outcome> => {
    const result = await deleteRange(token, { confirm: form.get("confirm") ?? undefined, range: { from: text(form, "from"), to: text(form, "to") } });
    bookingPages();
    if (!result.ok) return result;
    if (result.data.status === "needs_confirmation") {
      return { ok: true, confirm: { violations: [], affected: result.data.affected, kept: result.data.notCancelled, fingerprint: result.data.fingerprint } };
    }
    return { ok: true, done: result.data.deleted, kept: result.data.notCancelled };
  });
}

// The client of a confirmed booking, from its detail (spec M-6/AK6). The version goes along (M-3/AK8).
export async function assignClientAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("bookings.manage", "/sprava", form, async (token) => {
    const result = await assignClient(token, { bookingId: text(form, "bookingId"), version: text(form, "version"), client: text(form, "client") });
    bookingPages();
    return result;
  });
}

// The card file (spec M-6/AK4, AK5). Each form sends the version it showed; whatever the result, the card is read
// again, so after a refusal (changed meanwhile) the page shows the real state. The list and the bookings' pages show
// names and phones of cards too, so the whole owner's part is read again.
export async function updateClientAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("clients.manage", "/sprava", form, async (token) => {
    const result = await updateClient(token, {
      clientId: text(form, "clientId"),
      version: text(form, "version"),
      name: text(form, "name"),
      phone: text(form, "phone"),
      address: text(form, "address"),
    });
    bookingPages();
    return result;
  });
}

export async function addNoteAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("clients.manage", "/sprava", form, async (token) => {
    const result = await addNote(token, { clientId: text(form, "clientId"), noteDate: text(form, "noteDate"), text: text(form, "text") });
    bookingPages();
    return result;
  });
}

export async function updateNoteAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("clients.manage", "/sprava", form, async (token) => {
    const result = await updateNote(token, {
      noteId: text(form, "noteId"),
      version: text(form, "version"),
      noteDate: text(form, "noteDate"),
      text: text(form, "text"),
    });
    bookingPages();
    return result;
  });
}

export async function deleteNoteAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  return run("clients.manage", "/sprava", form, async (token) => {
    const result = await deleteNote(token, { noteId: text(form, "noteId"), version: text(form, "version") });
    bookingPages();
    return result;
  });
}

// Deleting a client without bookings (spec M-6/AK8): the first sending asks with the number of notes, "Smazat
// natrvalo" sends the server's fingerprint back. The card is gone afterwards, so the page goes to the list (redirect()
// after run(), as for a deleted booking).
export async function deleteClientAction(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  const state = await run("clients.manage", "/sprava/klienti", form, async (token): Promise<Outcome> => {
    const result = await deleteClient(token, { clientId: text(form, "clientId"), confirm: form.get("confirm") ?? undefined });
    bookingPages();
    if (!result.ok) return result;
    if (result.data.status === "needs_confirmation") {
      return { ok: true, confirm: { violations: [], noteCount: result.data.noteCount, fingerprint: result.data.fingerprint } };
    }
    return { ok: true };
  });
  if (state.status === "saved") redirect("/sprava/klienti");
  return state;
}
