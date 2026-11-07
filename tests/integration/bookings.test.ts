import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { inTransaction, queries } from "@/db/transaction";
import { recordAudit } from "@/modules/audit";
import { createBooking } from "@/modules/bookings";
import { listActiveServices } from "@/modules/services";

// Every test uses its own form token, so tests can share the test database and run repeatedly.
const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f"; // seeded by migrations/0001
// Saturday 2026-11-07, 11:00 in Prague. This file books only on Tuesday 2026-11-10; other test files use other days.
const NOW = new Date("2026-11-07T10:00:00Z");
const clock = () => NOW;

const form = (overrides: Record<string, unknown> = {}) => ({
  serviceId: SERVICE_ID,
  date: "2026-11-10",
  time: "10:00",
  name: "Test Klient",
  phone: "+420 777 000 111",
  formToken: randomUUID(),
  ...overrides,
});

async function rows(query: ReturnType<typeof sql>) {
  return (await getDb().execute(query)).rows as Record<string, unknown>[];
}
beforeEach(() => getDb().execute(sql`delete from bookings where starts_at >= '2026-11-10' and starts_at < '2026-11-11'`));

const bookingsWithToken = (token: string) => rows(sql`select * from bookings where form_token = ${token}`);
const auditFor = (id: string) => rows(sql`select * from audit_log where entity_id = ${id} order by id`);

describe("client creates a booking", () => {
  test("F-6/AK1 a sent booking is saved as pending", async () => {
    const input = form();
    const result = await createBooking(input, clock);

    expect(result).toMatchObject({ ok: true, data: { status: "pending", customerName: "Test Klient", serviceName: "Klasická masáž zad" } });
    const saved = await bookingsWithToken(input.formToken);
    expect(saved).toHaveLength(1);
    expect(saved[0].status).toBe("pending");
  });

  test("F-1/AK1 the active service comes from the database; price and duration of a booking are not taken from the form", async () => {
    const services = await listActiveServices();
    expect(services).toEqual({
      ok: true,
      data: [{ id: SERVICE_ID, name: "Klasická masáž zad", description: "Uvolňující masáž zad a šíje.", durationMinutes: 60, priceCzk: 700 }],
    });

    const input = form({ durationMinutes: 5, priceCzk: 1 });
    await createBooking(input, clock);
    const [saved] = await bookingsWithToken(input.formToken);
    expect(new Date(String(saved.ends_at)).getTime() - new Date(String(saved.starts_at)).getTime()).toBe(60 * 60_000);
  });

  test("F-6/AK3 the same form sent twice, one after another and at the same time, saves one booking and one audit entry", async () => {
    const input = form();
    const first = await createBooking(input, clock);
    const [second, third] = await Promise.all([createBooking(input, clock), createBooking(input, clock)]);

    expect(first.ok && second.ok && third.ok).toBe(true);
    const saved = await bookingsWithToken(input.formToken);
    expect(saved).toHaveLength(1);
    expect(await auditFor(String(saved[0].id))).toHaveLength(1);
  });

  test("F-6/AK3 two parallel first submissions of one form save one booking", async () => {
    const input = form();
    const results = await Promise.all([createBooking(input, clock), createBooking(input, clock)]);

    expect(results.every((r) => r.ok)).toBe(true);
    expect(await bookingsWithToken(input.formToken)).toHaveLength(1);
  });

  test("Prague 10:00 is stored as the right instant", async () => {
    const input = form({ date: "2026-11-10", time: "10:00" });
    const result = await createBooking(input, clock);
    expect(result.ok && result.data.startsAt.toISOString()).toBe("2026-11-10T09:00:00.000Z");
  });

  test.each([
    ["empty name", { name: "  " }, "INVALID_INPUT"],
    ["phone with letters", { phone: "volejte mi" }, "INVALID_INPUT"],
    ["missing form token", { formToken: undefined }, "INVALID_INPUT"],
    ["time that does not exist", { time: "24:00" }, "INVALID_INPUT"],
    ["today", { date: "2026-11-07" }, "BOOKING_CLOSED"],
    ["day 91", { date: "2027-02-06" }, "TOO_FAR_AHEAD"],
    ["Saturday (closed)", { date: "2026-11-14" }, "DAY_CLOSED"],
    ["before opening", { time: "08:30" }, "OUTSIDE_HOURS"],
    ["time off the grid", { time: "09:15" }, "NOT_ON_GRID"],
    ["unknown service", { serviceId: randomUUID() }, "SERVICE_NOT_FOUND"],
  ])("rejected booking (%s) returns its code and saves nothing", async (_, overrides, code) => {
    const input = form(overrides);
    expect(await createBooking(input, clock)).toEqual({ ok: false, error: code });
    if (typeof input.formToken === "string") expect(await bookingsWithToken(input.formToken)).toHaveLength(0);
  });
});

describe("audit log in the same transaction", () => {
  test("L-1/AK1 creating a booking writes an audit entry: who, when, what", async () => {
    const input = form();
    const result = await createBooking(input, clock);
    if (!result.ok) throw new Error(result.error);

    const entries = await auditFor(result.data.id);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ action: "booking.created", actor: "client", before: null });
    expect(entries[0].after).toMatchObject({ status: "pending", customerName: "Test Klient", startsAt: "2026-11-10T09:00:00.000Z" });
    expect(Math.abs(Date.now() - new Date(String(entries[0].occurred_at)).getTime())).toBeLessThan(60_000);
  });

  test("L-1/AK3 when the change fails, no audit entry stays; when the audit write fails, the change is not saved", async () => {
    const entityId = randomUUID();
    await expect(
      inTransaction(async (tx) => {
        await recordAudit(tx, { action: "booking.created", actor: "client", entityId, before: null, after: null });
        throw new Error("change failed after the audit entry");
      }),
    ).rejects.toThrow("change failed");
    expect(await auditFor(entityId)).toHaveLength(0);

    const token = randomUUID();
    await expect(
      inTransaction(async (tx) => {
        await queries(tx).execute(
          sql`insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, form_token)
              values (${SERVICE_ID}, 'Klasická masáž zad', 60, 700, '2026-11-10 14:00+01', '2026-11-10 15:00+01', 'Test', '777000111', ${token})`,
        );
        // actor outside the allowed values: the database refuses the audit entry
        await recordAudit(tx, { action: "booking.created", actor: "robot" as "client", entityId: token, before: null, after: null });
      }),
      // 23514 = check_violation of the audit table: it is the audit write that fails, not the booking (Codex review)
    ).rejects.toMatchObject({ cause: { code: "23514" } });
    expect(await bookingsWithToken(token)).toHaveLength(0);
  });
});
