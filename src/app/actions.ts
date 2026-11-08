"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { login, logout } from "@/modules/auth";
import { confirmBooking, createBooking } from "@/modules/bookings";
import { getContactPhone } from "@/modules/settings";
import { logError } from "@/shared/log";
import type { ErrorCode } from "@/texts/cs";
import { formatDateTime } from "./format";
import { clientAddress, isFromThisSite } from "./request-guard";
import { SESSION_COOKIE } from "./session";

// Every export of this file is a server action, i.e. a public endpoint: only the actions themselves live here.

export type BookingState =
  | { status: "idle" }
  | { status: "error"; code: ErrorCode }
  | { status: "saved"; summary: { serviceName: string; when: string; name: string; phone: string }; contactPhone: string };

export async function createBookingAction(_previous: BookingState, form: FormData): Promise<BookingState> {
  if (!(await isFromThisSite())) return { status: "error", code: "FOREIGN_REQUEST" };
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
    if (!result.ok) return { status: "error", code: result.error };
    const { serviceName, startsAt, customerName, customerPhone } = result.data;
    // The number clients call to cancel is a setting the owner can change (spec M-8/AK4).
    const contact = await getContactPhone();
    const summary = { serviceName, when: formatDateTime(startsAt), name: customerName, phone: customerPhone };
    if (!contact.ok) return { status: "error", code: "UNEXPECTED" }; // never: the migration inserts the row
    return { status: "saved", summary, contactPhone: contact.data };
  } catch (error) {
    logError("OPERATION_FAILED", "bookings.create", error);
    return { status: "error", code: "UNEXPECTED" };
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
    await confirmBooking((await cookies()).get(SESSION_COOKIE)?.value, String(form.get("bookingId") ?? ""));
  } catch (error) {
    logError("OPERATION_FAILED", "bookings.confirm", error);
  }
  revalidatePath("/sprava");
}
