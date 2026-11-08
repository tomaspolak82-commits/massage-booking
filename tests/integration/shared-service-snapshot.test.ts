import { randomInt, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { createBooking as createGuardedBooking } from "@/modules/bookings";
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


// A booking keeps the service as it was when it was made (R-13), also for a resent form (R-15/AK3).
// Creates its own service, so it is a shared-* file (the client sees every active service). Books only on 2026-11-17.
const SERVICE_ID = "0b6f6a52-6f7e-4f43-9d8c-5a3e1c2b7d41";
const NOW = new Date("2026-11-07T10:00:00Z"); // Saturday, 11:00 in Prague
const clock = () => NOW;

const form = (overrides: Record<string, unknown> = {}) => ({
  serviceId: SERVICE_ID,
  date: "2026-11-17",
  time: "10:00",
  name: "Test Snímek",
  location: "studio",
  phone: randomPhone(),
  formToken: randomUUID(),
  ...overrides,
});

async function cleanUp() {
  await getDb().execute(sql`delete from bookings where service_id = ${SERVICE_ID}`);
  await getDb().execute(sql`delete from services where id = ${SERVICE_ID}`);
}
beforeAll(async () => {
  await cleanUp();
  await getDb().execute(sql`insert into services (id, name, description, duration_minutes, price_czk, active)
    values (${SERVICE_ID}, 'Test snímek', 'Služba jen pro test.', 30, 500, true)`);
});
afterAll(cleanUp);

const editService = (name: string, minutes: number, price: number, active = true) =>
  getDb().execute(sql`update services set name = ${name}, duration_minutes = ${minutes}, price_czk = ${price}, active = ${active}
    where id = ${SERVICE_ID}`);
const saved = async (token: string) =>
  (await getDb().execute(sql`select service_name, service_duration_minutes, service_price_czk, starts_at, ends_at
    from bookings where form_token = ${token}`)).rows;

describe("booking keeps its service", () => {
  test("R-13/AK1 a booking saves name, length and price of its service; a later edit of the service does not change them", async () => {
    await editService("Test snímek", 30, 500);
    const input = form();
    const first = await createBooking(input, clock);
    expect(first).toMatchObject({ ok: true, data: { serviceName: "Test snímek" } });
    const before = await saved(input.formToken);
    expect(before).toMatchObject([{ service_name: "Test snímek", service_duration_minutes: 30, service_price_czk: 500 }]);

    await editService("Přejmenovaná služba", 45, 900);
    expect(await saved(input.formToken)).toEqual(before);
  });

  test("R-15/AK3 the same form sent again after the service was edited or deactivated returns the original booking", async () => {
    await editService("Test snímek", 30, 500);
    const input = form({ time: "12:00" });
    const first = await createBooking(input, clock);
    expect(first.ok).toBe(true);

    await editService("Přejmenovaná služba", 45, 900);
    expect(await createBooking(input, clock)).toEqual(first);

    await editService("Přejmenovaná služba", 45, 900, false);
    expect(await createBooking(input, clock)).toEqual(first);
    // A new form for the deactivated service is refused (R-15/AK1 is tested with the services module).
    expect(await createBooking(form({ time: "14:00" }), clock)).toEqual({ ok: false, error: "SERVICE_NOT_FOUND" });
    expect(await saved(input.formToken)).toHaveLength(1);
  });
});
