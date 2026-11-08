import { randomInt, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { login } from "@/modules/auth";
import { bookingOptions, createBooking as createGuardedBooking } from "@/modules/bookings";
import {
  createService,
  deleteService,
  listActiveServices,
  listAllServices,
  setServiceActive,
  updateService,
} from "@/modules/services";
import { setOwnerPassword } from "../../scripts/owner-set-password.mjs";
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


// Managing the catalogue (spec M-7, R-15, L-1/AK4). Changes services every client sees, so it is a shared-* file
// (runs after all other files, one at a time). Services made here are named "Test správa …" and removed after
// each test; bookings only on 2026-11-18.
const PASSWORD = "correct horse battery staple";
const NOW = new Date("2026-11-07T10:00:00Z"); // Saturday, 11:00 in Prague
const DAY = "2026-11-18";
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
let token: string;

async function rows(query: ReturnType<typeof sql>) {
  return (await getDb().execute(query)).rows as Record<string, unknown>[];
}
async function cleanUp() {
  await getDb().execute(sql`delete from bookings where service_id in (select id from services where name like 'Test správa%')`);
  await getDb().execute(sql`delete from services where name like 'Test správa%'`);
}
beforeAll(async () => {
  await setOwnerPassword(pool, PASSWORD);
  await getDb().execute(sql`delete from login_attempts`);
  const session = await login(PASSWORD, `test-${randomUUID()}`);
  if (!session.ok) throw new Error(session.error);
  token = session.data.token;
});
beforeEach(cleanUp);
afterAll(async () => {
  await cleanUp();
  await pool.end();
});

const input = (overrides: Record<string, string> = {}) => ({
  name: "Test správa masáž",
  description: "Služba jen pro test.",
  durationMinutes: "30",
  priceCzk: "500",
  ...overrides,
});
async function newService(overrides: Record<string, string> = {}) {
  const result = await createService(token, input(overrides));
  if (!result.ok) throw new Error(result.error);
  return result.data;
}
const book = (serviceId: string, time = "10:00", formToken = randomUUID()) =>
  createBooking({ serviceId, location: "studio", date: DAY, time, name: "Test Správa", phone: randomPhone(), formToken }, () => NOW);
const offeredNames = async () => {
  const active = await listActiveServices();
  return active.ok ? active.data.map((s) => s.name) : [];
};
const auditFor = (id: string) => rows(sql`select action, actor, before, after from audit_log where entity_id = ${id} order by id`);

describe("owner manages services", () => {
  test("M-7/AK1 a new service is offered to clients right away and can be booked", async () => {
    const service = await newService();
    expect(service).toMatchObject({ name: "Test správa masáž", durationMinutes: 30, priceCzk: 500, active: true });
    expect(await offeredNames()).toContain("Test správa masáž");
    const options = await bookingOptions(service.id, "studio", DAY, NOW);
    expect(options.ok && options.data.times).toContain("16:30");
    expect(await book(service.id)).toMatchObject({ ok: true, data: { serviceName: "Test správa masáž" } });
  });

  test("M-7/AK2 an edit shows in the offer right away (a longer service gets fewer start times)", async () => {
    const service = await newService();
    expect(await updateService(token, service.id, input({ name: "Test správa delší", durationMinutes: "90" }))).toMatchObject({ ok: true });
    expect(await offeredNames()).toContain("Test správa delší");
    const options = await bookingOptions(service.id, "studio", DAY, NOW);
    expect(options.ok && options.data.times).toContain("15:30");
    expect(options.ok && options.data.times).not.toContain("16:00");
  });

  test.each([
    ["durationMinutes", "15", true],
    ["durationMinutes", "240", true],
    ["durationMinutes", "10", false],
    ["durationMinutes", "245", false],
    ["durationMinutes", "17", false],
    ["durationMinutes", "", false],
    ["durationMinutes", "30.5", false],
    ["priceCzk", "0", true],
    ["priceCzk", "20000", true],
    ["priceCzk", "-1", false],
    ["priceCzk", "20001", false],
    ["priceCzk", "", false],
    ["name", "Test správa " + "ž".repeat(68), true],
    ["name", "Test správa " + "ž".repeat(69), false],
    ["name", "   ", false],
    ["name", "  Test správa ořezaná  ", true],
    ["description", "ž".repeat(500), true],
    ["description", "ž".repeat(501), false],
    ["description", "", false],
  ])("M-7/AK2 %s = %j is accepted: %s", async (field, value, accepted) => {
    const result = await createService(token, input({ [field]: value }));
    expect(result.ok).toBe(accepted);
    if (!result.ok) expect(result.error).toBe("INVALID_INPUT");
    if (value.includes("ořezaná")) expect(result.ok && result.data.name).toBe("Test správa ořezaná");
  });

  test("M-7/AK3 without a login no service operation changes anything", async () => {
    const service = await newService();
    for (const badToken of [undefined, "not-a-session"]) {
      expect(await listAllServices(badToken)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await createService(badToken, input({ name: "Test správa cizí" }))).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await updateService(badToken, service.id, input({ name: "Test správa změněná" }))).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await setServiceActive(badToken, service.id, false)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await deleteService(badToken, service.id)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
    const all = await listAllServices(token);
    expect(all.ok && all.data.filter((s) => s.name.startsWith("Test správa"))).toEqual([service]);
  });

  test("R-15/AK1 a deactivated service is not offered and cannot be booked, also from a page loaded before; its bookings stay", async () => {
    const service = await newService();
    const before = await book(service.id, "10:00");
    expect(before.ok).toBe(true);
    // The client loaded the page while the service was active ...
    const loaded = await bookingOptions(service.id, "studio", DAY, NOW);
    expect(loaded.ok && loaded.data.times).toContain("14:00");

    expect(await setServiceActive(token, service.id, false)).toMatchObject({ ok: true, data: { active: false } });
    expect(await offeredNames()).not.toContain("Test správa masáž");
    expect(await bookingOptions(service.id, "studio", DAY, NOW)).toEqual({ ok: false, error: "SERVICE_NOT_FOUND" });
    // ... and sends the form after the deactivation.
    expect(await book(service.id, "14:00")).toEqual({ ok: false, error: "SERVICE_NOT_FOUND" });
    expect(await rows(sql`select status from bookings where service_id = ${service.id}`)).toEqual([{ status: "pending" }]);
  });

  test("M-7/AK4 a deactivated service can be activated again and is offered again", async () => {
    const service = await newService();
    await setServiceActive(token, service.id, false);
    expect(await setServiceActive(token, service.id, true)).toMatchObject({ ok: true, data: { active: true } });
    expect(await offeredNames()).toContain("Test správa masáž");
    expect((await book(service.id)).ok).toBe(true);
  });

  test("R-15/AK2 a service with a booking, even a cancelled one, cannot be deleted; an unused one can", async () => {
    const used = await newService({ name: "Test správa použitá" });
    const booked = await book(used.id);
    if (!booked.ok) throw new Error(booked.error);
    await getDb().execute(sql`update bookings set status = 'cancelled' where id = ${booked.data.id}`);
    expect(await deleteService(token, used.id)).toEqual({ ok: false, error: "SERVICE_IN_USE" });
    expect(await rows(sql`select 1 from services where id = ${used.id}`)).toHaveLength(1);

    const unused = await newService({ name: "Test správa nepoužitá" });
    expect(await deleteService(token, unused.id)).toEqual({ ok: true, data: null });
    expect(await rows(sql`select 1 from services where id = ${unused.id}`)).toHaveLength(0);
    expect(await deleteService(token, unused.id)).toEqual({ ok: false, error: "SERVICE_NOT_FOUND" });
  });
});

describe("audit of the catalogue", () => {
  test("L-1/AK4 creating, editing, deactivating, activating and deleting a service writes entries with the changed values only", async () => {
    const service = await newService();
    await updateService(token, service.id, input({ priceCzk: "650" }));
    await updateService(token, service.id, input({ priceCzk: "650" })); // no change: no entry
    await setServiceActive(token, service.id, false);
    await setServiceActive(token, service.id, true);
    await deleteService(token, service.id);

    expect(await auditFor(service.id)).toEqual([
      {
        action: "service.created",
        actor: "owner",
        before: null,
        after: { name: "Test správa masáž", description: "Služba jen pro test.", durationMinutes: "30", priceCzk: "500", active: "true" },
      },
      { action: "service.updated", actor: "owner", before: { priceCzk: "500" }, after: { priceCzk: "650" } },
      { action: "service.deactivated", actor: "owner", before: { active: "true" }, after: { active: "false" } },
      { action: "service.activated", actor: "owner", before: { active: "false" }, after: { active: "true" } },
      {
        action: "service.deleted",
        actor: "owner",
        before: { name: "Test správa masáž", description: "Služba jen pro test.", durationMinutes: "30", priceCzk: "650", active: "true" },
        after: null,
      },
    ]);
  });

  test("L-1/AK4 when the audit entry cannot be written, the change of the service is not saved either", async () => {
    const service = await newService();
    // A temporary rule makes the audit write fail (this file runs alone, see the header).
    await getDb().execute(sql`alter table audit_log add constraint test_refuse_service_update check (action <> 'service.updated') not valid`);
    try {
      await expect(updateService(token, service.id, input({ priceCzk: "999" }))).rejects.toMatchObject({ cause: { code: "23514" } });
    } finally {
      await getDb().execute(sql`alter table audit_log drop constraint test_refuse_service_update`);
    }
    expect(await rows(sql`select price_czk from services where id = ${service.id}`)).toEqual([{ price_czk: 500 }]);
  });
});
