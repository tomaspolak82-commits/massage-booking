import { randomInt, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { inTransaction, queries } from "@/db/transaction";
import { recordAudit } from "@/modules/audit";
import { bookingOptions, createBooking as createGuardedBooking } from "@/modules/bookings";
import { listActiveServices } from "@/modules/services";
import { createChallenge, pbkdf2, solveChallenge } from "altcha/lib";

const { deriveKey } = pbkdf2;

// Every booking gets its own phone: the limit per phone (R-06) would refuse a third booking of one number.
const randomPhone = () => String(randomInt(700_000_000, 800_000_000));

// Every booking needs a solved ALTCHA challenge and its own address (R-18). The challenge is signed here with the
// test key and cost 1 so the tests stay fast; the server checks it like any other.
async function guard() {
  const challenge = await createChallenge({
    algorithm: "PBKDF2/SHA-256",
    cost: 1,
    deriveKey,
    expiresAt: new Date(Date.now() + 600_000),
    hmacSignatureSecret: String(process.env.ALTCHA_HMAC_KEY),
  });
  const solution = await solveChallenge({ challenge, deriveKey });
  return { altcha: Buffer.from(JSON.stringify({ challenge, solution })).toString("base64"), clientKey: `test-${randomUUID()}` };
}
const createBooking = async (input: unknown, clock: () => Date) => createGuardedBooking(input, clock, await guard());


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
  location: "studio",
  phone: randomPhone(),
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
    ["phone with letters (R-08)", { phone: "volejte mi" }, "INVALID_PHONE"],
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

// Saves the form and returns the stored row, or the error code when nothing was stored.
async function saveAndRead(overrides: Record<string, unknown>) {
  const input = form(overrides);
  const result = await createBooking(input, clock);
  const saved = await bookingsWithToken(input.formToken as string);
  if (!result.ok) {
    expect(saved).toHaveLength(0);
    return result.error;
  }
  expect(saved).toHaveLength(1);
  return saved[0];
}

describe("place of the massage (F-2)", () => {
  test.each([
    ["missing", undefined],
    ["empty", ""],
    ["unknown", "garden"],
    ["old name", "at_home"],
  ])("F-2/AK2 place %s is refused and nothing is saved", async (_, location) => {
    expect(await saveAndRead({ location })).toBe("INVALID_LOCATION");
  });

  test("F-2/AK2 the saved booking has the place the client chose", async () => {
    expect(await saveAndRead({ location: "studio" })).toMatchObject({ location: "studio", customer_address: null });
    expect(await saveAndRead({ location: "client_home", time: "13:00", address: "Dlouhá 12, Praha" })).toMatchObject({
      location: "client_home",
      customer_address: "Dlouhá 12, Praha",
    });
  });

  test("F-2/AK2 a time offered for our place but sent for the client's place, where the travel pause does not fit, is refused", async () => {
    expect(await saveAndRead({ time: "09:00" })).toMatchObject({ location: "studio" });
    const studio = await bookingOptions(SERVICE_ID, "studio", "2026-11-10", NOW);
    const clientHome = await bookingOptions(SERVICE_ID, "client_home", "2026-11-10", NOW);
    // Pause at our place 0, travel pause 30 (defaults, migrations/0004): after 9:00-10:00 at our place,
    // our place is offered from 10:00, the client's place from 10:30 (the server half of F-2/AK1).
    expect(studio.ok && studio.data.times).toContain("10:00");
    expect(clientHome.ok && clientHome.data.times).not.toContain("10:00");
    expect(clientHome.ok && clientHome.data.times).toContain("10:30");

    expect(await saveAndRead({ time: "10:00", location: "client_home", address: "Dlouhá 12, Praha" })).toBe("SLOT_TAKEN");
    expect(await saveAndRead({ time: "10:30", location: "client_home", address: "Dlouhá 12, Praha" })).toMatchObject({ location: "client_home" });
  });

  test("the offer refuses a place that does not exist", async () => {
    expect(await bookingOptions(SERVICE_ID, "garden", "2026-11-10", NOW)).toEqual({ ok: false, error: "INVALID_LOCATION" });
  });
});

describe("Czech phone number (R-08)", () => {
  test.each(["777123456", "777 123 456", "+420777123456", "+420 777 123 456"])("R-08/AK1 %j is accepted and stored as 777 123 456", async (phone) => {
    expect(await saveAndRead({ phone })).toMatchObject({ customer_phone: "777 123 456" });
  });

  test.each([
    ["8 digits", "77712345"],
    ["10 digits", "7771234567"],
    ["00420", "00420777123456"],
    ["+421", "+421777123456"],
    ["first digit 0", "077123456"],
    ["letters", "777abc456"],
    ["empty", ""],
  ])("R-08/AK1 %s (%j) is refused with INVALID_PHONE", async (_, phone) => {
    expect(await saveAndRead({ phone })).toBe("INVALID_PHONE");
  });
});

describe("address, name and note (R-09, F-4)", () => {
  const atClient = (address: unknown, extra: Record<string, unknown> = {}) => saveAndRead({ location: "client_home", address, ...extra });

  test.each([
    ["missing", undefined],
    ["empty", ""],
    ["only spaces", "     "],
    ["4 characters", "Dům1"],
    ["201 characters", "ž".repeat(201)],
  ])("R-09/AK1 at the client's place an address that is %s is refused", async (_, address) => {
    expect(await atClient(address)).toBe("INVALID_ADDRESS");
  });

  test("R-09/AK1 at the client's place 5 and 200 characters pass, counted as characters (diacritics), spaces at the edges trimmed", async () => {
    expect(await atClient("Dům 1")).toMatchObject({ customer_address: "Dům 1" });
    expect(await atClient(`  ${"ž".repeat(200)}  `, { time: "13:00" })).toMatchObject({ customer_address: "ž".repeat(200) });
  });

  test("F-4/AK1 an address sent for our place is not stored, even a long one", async () => {
    expect(await saveAndRead({ location: "studio", address: "x".repeat(1000) })).toMatchObject({ location: "studio", customer_address: null });
  });

  test("R-09/AK1 name 1-100 characters is required at both places", async () => {
    expect(await saveAndRead({ name: "ř".repeat(100) })).toMatchObject({ customer_name: "ř".repeat(100) });
    expect(await saveAndRead({ name: "ř".repeat(101), time: "13:00" })).toBe("INVALID_INPUT");
    expect(await atClient("Dlouhá 12, Praha", { name: "", time: "13:00" })).toBe("INVALID_INPUT");
  });

  test("R-09/AK1 the note is optional, up to 500 characters; an empty note is stored as none", async () => {
    expect(await saveAndRead({ note: "  budou dvě osoby  " })).toMatchObject({ note: "budou dvě osoby" });
    expect(await saveAndRead({ note: "   ", time: "13:00" })).toMatchObject({ note: null });
    expect(await saveAndRead({ note: "é".repeat(500), time: "15:00" })).toMatchObject({ note: "é".repeat(500) });
    expect(await saveAndRead({ note: "é".repeat(501), time: "16:00" })).toBe("INVALID_INPUT");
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
              values (${SERVICE_ID}, 'Klasická masáž zad', 60, 700, '2026-11-10 14:00+01', '2026-11-10 15:00+01', 'Test', '777 000 111', ${token})`,
        );
        // actor outside the allowed values: the database refuses the audit entry
        await recordAudit(tx, { action: "booking.created", actor: "robot" as "client", entityId: token, before: null, after: null });
      }),
      // 23514 = check_violation of the audit table: it is the audit write that fails, not the booking (Codex review)
    ).rejects.toMatchObject({ cause: { code: "23514" } });
    expect(await bookingsWithToken(token)).toHaveLength(0);
  });
});
