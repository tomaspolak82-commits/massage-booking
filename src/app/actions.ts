"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { login, logout } from "@/modules/auth";
import { confirmBooking, createBooking } from "@/modules/bookings";
import { logError } from "@/shared/log";
import type { ErrorCode } from "@/texts/cs";
import { formatDateTime } from "./format";
import { clientAddress, isFromThisSite } from "./request-guard";
import { SESSION_COOKIE } from "./session";

// Every export of this file is a server action, i.e. a public endpoint: only the actions themselves live here.

// What the client typed, sent back with an error so the form shows it again instead of empty fields (F-4/AK2).
// Only the client's own values: nothing from the database (R-12).
type SubmittedValues = { time: string; name: string; phone: string; address: string; note: string };

export type BookingState =
  | { status: "idle" }
  | { status: "error"; code: ErrorCode; values: SubmittedValues }
  | { status: "saved"; summary: { serviceName: string; when: string; name: string; phone: string } };

const MAX_ECHO_LENGTH = 1_000;
const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.slice(0, MAX_ECHO_LENGTH) : "";
};

export async function createBookingAction(_previous: BookingState, form: FormData): Promise<BookingState> {
  const values: SubmittedValues = {
    time: field(form, "time"),
    name: field(form, "name"),
    phone: field(form, "phone"),
    address: field(form, "address"),
    note: field(form, "note"),
  };
  if (!(await isFromThisSite())) return { status: "error", code: "FOREIGN_REQUEST", values };
  try {
    const result = await createBooking(
      {
        serviceId: form.get("serviceId"),
        location: form.get("location"),
        date: form.get("date"),
        time: form.get("time"),
        name: form.get("name"),
        phone: form.get("phone"),
        address: form.get("address"),
        note: form.get("note"),
        formToken: form.get("formToken"),
      },
      // Read after the booking lock, not now (see createBooking).
      () => new Date(),
      // Protection against robots (R-18): the widget sends its solution as the field "altcha".
      { altcha: form.get("altcha"), clientKey: await clientAddress() },
    );
    if (!result.ok) return { status: "error", code: result.error, values };
    // Saved: from here on nothing is read from the database, so a saved booking is never reported as an error
    // (R-11/AK1). The contact phone for the confirmation came with the page (plan phase 5, T5).
    const { serviceName, startsAt, customerName, customerPhone } = result.data;
    return { status: "saved", summary: { serviceName, when: formatDateTime(startsAt), name: customerName, phone: customerPhone } };
  } catch (error) {
    logError("OPERATION_FAILED", "bookings.create", error);
    return { status: "error", code: "UNEXPECTED", values };
  }
}

export type LoginState = { status: "idle" } | { status: "error"; code: ErrorCode };

export async function loginAction(_previous: LoginState, form: FormData): Promise<LoginState> {
  if (!(await isFromThisSite())) return { status: "error", code: "FOREIGN_REQUEST" };
  let result;
  try {
    result = await login(String(form.get("password") ?? ""), await clientAddress());
  } catch (error) {
    logError("OPERATION_FAILED", "auth.login", error);
    return { status: "error", code: "UNEXPECTED" };
  }
  if (!result.ok) return { status: "error", code: result.error };
  (await cookies()).set(SESSION_COOKIE, result.data.token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires: result.data.expiresAt,
  });
  redirect("/sprava");
}

export async function logoutAction(): Promise<void> {
  if (!(await isFromThisSite())) return;
  const cookieStore = await cookies();
  await logout(cookieStore.get(SESSION_COOKIE)?.value);
  cookieStore.delete(SESSION_COOKIE);
  redirect("/sprava");
}

export async function confirmAction(form: FormData): Promise<void> {
  if (!(await isFromThisSite())) return;
  try {
    // The login is checked inside confirmBooking (spec Z-2). A refused confirmation changes nothing and the
    // refreshed page shows the real state: the login form without a session, the unchanged row otherwise.
    // The chosen client of the card file goes along (M-6/AK1); an empty choice is refused by the module.
    await confirmBooking((await cookies()).get(SESSION_COOKIE)?.value, String(form.get("bookingId") ?? ""), undefined, String(form.get("client") ?? ""));
  } catch (error) {
    logError("OPERATION_FAILED", "bookings.confirm", error);
  }
  revalidatePath("/sprava");
}
