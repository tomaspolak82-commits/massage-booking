import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { createBooking } from "@/modules/bookings";
import { bookingGuard, randomPhone } from "./support";

// R-11/AK1: when saving is rolled back, the booking is not in the database. The audit write is made to fail
// (only for new bookings, only in this file); the booking and its audit entry are one transaction (L-1/AK3).
// The client then gets the general error with the contact phone: the action catches the error (src/app/actions.ts)
// and the form adds the phone to every error (booking-form.tsx).
vi.mock("@/modules/audit", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/modules/audit")>();
  return {
    ...original,
    recordAudit: vi.fn(async (...args: Parameters<typeof original.recordAudit>) => {
      if (args[1].action === "booking.created") throw new Error("audit write failed (test)");
      return original.recordAudit(...args);
    }),
  };
});

const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f"; // seeded by migrations/0001
const NOW = new Date("2026-11-07T10:00:00Z");
// This file books only on Friday 2027-01-15; nothing stays saved. A booking left by a broken run (e.g. the planted bug
// "audit failure ignored") would take the time, so it is removed first.
beforeEach(async () => {
  await getDb().execute(sql`delete from bookings where customer_name = 'Test Návrat'`);
});

test("R-11/AK1 when the audit write fails, the booking is rolled back and is not in the database", async () => {
  const formToken = randomUUID();
  const sent = createBooking(
    { serviceId: SERVICE_ID, location: "studio", date: "2027-01-15", time: "13:00", name: "Test Návrat", phone: randomPhone(), formToken },
    () => NOW,
    await bookingGuard(),
  );

  await expect(sent).rejects.toThrow("audit write failed (test)");
  expect((await getDb().execute(sql`select id from bookings where form_token = ${formToken}`)).rows).toEqual([]);
  expect((await getDb().execute(sql`select id from bookings where customer_name = 'Test Návrat'`)).rows).toEqual([]);
});
