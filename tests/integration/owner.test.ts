import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { listAudit } from "@/modules/audit";
import { login, logout, requireOwner } from "@/modules/auth";
import * as bookingsModule from "@/modules/bookings";
import {
  addBlock,
  assignClient,
  bookingDetail,
  bookingOptions,
  cancelBooking,
  cancelRange,
  clientBookings,
  confirmBooking,
  createBooking,
  createManualBooking,
  deleteBooking,
  deleteRange,
  ownerBlocks,
  ownerOverview,
  removeBlock,
  updateBooking,
} from "@/modules/bookings";
import { addNote, clientCard, clientChoices, clientList, deleteClient, deleteNote, updateClient, updateNote } from "@/modules/clients";
import { hashPassword, passwordProblem, setOwnerPassword } from "../../scripts/owner-set-password.mjs";
import { bookingGuard, randomPhone } from "./support";

// Login and owner operations share the owner account, sessions and the login attempt counter,
// so they live in one file: tests inside a file run one after another.
const PASSWORD = "correct horse battery staple";
const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f";
const NOW = new Date("2026-11-07T10:00:00Z");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });

async function rows(query: ReturnType<typeof sql>) {
  return (await getDb().execute(query)).rows as Record<string, unknown>[];
}
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const clientKey = () => `test-${randomUUID()}`;

async function signIn(): Promise<string> {
  const result = await login(PASSWORD, clientKey());
  if (!result.ok) throw new Error(result.error);
  return result.data.token;
}

async function newBooking(time = "11:00"): Promise<string> {
  const result = await createBooking(
    { serviceId: SERVICE_ID, location: "studio", date: "2026-11-12", time, name: "Test Klient", phone: randomPhone(), formToken: randomUUID() },
    () => NOW, await bookingGuard());
  if (!result.ok) throw new Error(result.error);
  return result.data.id;
}

beforeEach(async () => {
  // This file books only on 2026-11-12 (one booking per test); other test files use other days. Its blocks lie on
  // that day too, or on the days of a clock change, which the block tests remove again at once.
  await getDb().execute(sql`delete from bookings where starts_at >= '2026-11-12' and starts_at < '2026-11-13'`);
  await getDb().execute(sql`delete from blocks where starts_at < '2026-11-13' and ends_at > '2026-11-12'`);
  // A run stopped between adding and removing them (e.g. a planted bug) would leave them for the next run.
  await getDb().execute(sql`delete from blocks where (starts_at < '2027-03-29' and ends_at > '2027-03-27') or (starts_at < '2026-10-26' and ends_at > '2026-10-24')`);
  await getDb().execute(sql`delete from login_attempts`);
  await setOwnerPassword(pool, PASSWORD);
});

afterAll(() => pool.end());

describe("owner password", () => {
  test("Z-1/AK1 only a salted scrypt hash is stored; the same password gives a different hash; 12 to 256 characters", async () => {
    const [stored] = await rows(sql`select password_hash from owner`);
    expect(String(stored.password_hash)).toMatch(/^scrypt\$131072\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(String(stored.password_hash)).not.toContain(PASSWORD);
    expect(await hashPassword(PASSWORD)).not.toBe(await hashPassword(PASSWORD));

    expect(passwordProblem("x".repeat(11))).toBeDefined();
    expect(passwordProblem("x".repeat(12))).toBeUndefined();
    expect(passwordProblem("ž".repeat(256))).toBeUndefined();
    expect(passwordProblem("x".repeat(257))).toBeDefined();
    await expect(setOwnerPassword(pool, "short")).rejects.toThrow();
    expect((await login(PASSWORD, clientKey())).ok).toBe(true);
  });

  test("Z-1/AK2 a wrong password does not log in", async () => {
    expect(await login("wrong password!", clientKey())).toEqual({ ok: false, error: "LOGIN_FAILED" });
    expect(await login(PASSWORD.toUpperCase(), clientKey())).toEqual({ ok: false, error: "LOGIN_FAILED" });
    expect(await login("x".repeat(257), clientKey())).toEqual({ ok: false, error: "LOGIN_FAILED" });
    expect((await login(PASSWORD, clientKey())).ok).toBe(true);
  });

  test("Z-1/AK6 changing the password signs the owner out everywhere", async () => {
    const token = await signIn();
    expect((await requireOwner(token)).ok).toBe(true);

    await setOwnerPassword(pool, "another long password");

    expect(await requireOwner(token)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    expect((await login(PASSWORD, clientKey())).ok).toBe(false);
    expect((await login("another long password", clientKey())).ok).toBe(true);
  });

  test("Z-1/AK6 a login running while the password changes does not survive the change", async () => {
    // The change is still open when the login reads the old hash and creates its session (Codex review 2026-11-07).
    const change = await pool.connect();
    try {
      await change.query("begin");
      await change.query("update owner set password_hash = $1, updated_at = now() where id = 1", [await hashPassword("another long password")]);
      await change.query("delete from sessions");
      const raced = await login(PASSWORD, clientKey());
      await change.query("commit");

      if (raced.ok) expect(await requireOwner(raced.data.token)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    } finally {
      change.release();
    }
  });

  test("Z-1/AK5 expired sessions are deleted at the next login, valid ones stay", async () => {
    const kept = await signIn();
    await getDb().execute(sql`insert into sessions (token_hash, expires_at, password_set_at)
      values ('expired-session', now() - interval '1 minute', now())`);

    await signIn();

    expect(await rows(sql`select 1 from sessions where token_hash = 'expired-session'`)).toEqual([]);
    expect((await requireOwner(kept)).ok).toBe(true);
  });

  test("Z-1/AK1 a password the script accepts also logs in (length counted in characters, not UTF-16 units)", async () => {
    const emoji = "😀".repeat(129);
    expect(passwordProblem(emoji)).toBeUndefined();
    await setOwnerPassword(pool, emoji);
    expect((await login(emoji, clientKey())).ok).toBe(true);
  });
});

describe("login attempt limit", () => {
  test("Z-1/AK3 after 5 failures from one address, the correct password from it is refused; another address still logs in", async () => {
    const attacker = clientKey();
    for (let i = 0; i < 5; i += 1) expect(await login("wrong password!", attacker)).toEqual({ ok: false, error: "LOGIN_FAILED" });

    expect(await login(PASSWORD, attacker)).toEqual({ ok: false, error: "LOGIN_LOCKED" });
    expect((await login(PASSWORD, clientKey())).ok).toBe(true);
  });

  test("Z-1/AK3 after 20 failures in total, every address is refused", async () => {
    for (let i = 0; i < 20; i += 1) await getDb().execute(sql`insert into login_attempts (client_key) values (${clientKey()})`);
    expect(await login(PASSWORD, clientKey())).toEqual({ ok: false, error: "LOGIN_LOCKED" });
  });

  test("Z-1/AK3 the lock ends after 15 minutes", async () => {
    const attacker = clientKey();
    for (let i = 0; i < 6; i += 1) await login("wrong password!", attacker);
    expect(await login(PASSWORD, attacker)).toEqual({ ok: false, error: "LOGIN_LOCKED" });

    await getDb().execute(sql`update login_attempts set attempted_at = now() - interval '16 minutes'`);
    expect((await login(PASSWORD, attacker)).ok).toBe(true);
  });

  test("Z-1/AK3 parallel attempts do not get past the limit", async () => {
    const attacker = clientKey();
    const results = await Promise.all(Array.from({ length: 10 }, () => login("wrong password!", attacker)));

    // Every attempt is recorded before it is counted, so at most 5 reach the password check
    // (often fewer: when all are recorded before any is counted, all are refused).
    const checked = results.filter((r) => !r.ok && r.error === "LOGIN_FAILED").length;
    expect(checked).toBeLessThanOrEqual(5);
    expect(results.every((r) => !r.ok)).toBe(true);
    expect(await login(PASSWORD, attacker)).toEqual({ ok: false, error: "LOGIN_LOCKED" });
  });
});

describe("session", () => {
  test("Z-1/AK4 the database keeps only a hash of the session token", async () => {
    const token = await signIn();
    expect(await rows(sql`select 1 from sessions where token_hash = ${sha256(token)}`)).toHaveLength(1);
    expect(await rows(sql`select 1 from sessions where token_hash = ${token}`)).toHaveLength(0);
    expect(token.length).toBeGreaterThanOrEqual(43); // 32 random bytes
  });

  test("Z-1/AK5 a session lasts 12 hours, checking it does not extend it, and logout ends it at once", async () => {
    const token = await signIn();
    const [created] = await rows(sql`select expires_at, extract(epoch from expires_at - now()) as left from sessions where token_hash = ${sha256(token)}`);
    expect(Number(created.left)).toBeGreaterThan(12 * 3600 - 60);
    expect(Number(created.left)).toBeLessThanOrEqual(12 * 3600);

    await requireOwner(token);
    const [checked] = await rows(sql`select expires_at from sessions where token_hash = ${sha256(token)}`);
    expect(checked.expires_at).toEqual(created.expires_at);

    await getDb().execute(sql`update sessions set expires_at = now() - interval '1 second' where token_hash = ${sha256(token)}`);
    expect(await requireOwner(token)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });

    const second = await signIn();
    await logout(second);
    expect(await requireOwner(second)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
  });
});

describe("owner operations", () => {
  test("Z-2/AK1 without a valid login the list and confirmation return an error and change nothing", async () => {
    const id = await newBooking();
    for (const token of [undefined, "", "made-up-token"]) {
      expect(await ownerOverview(token, {})).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await confirmBooking(token, id)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
    const [booking] = await rows(sql`select status from bookings where id = ${id}`);
    expect(booking.status).toBe("pending");
    expect(await rows(sql`select 1 from audit_log where entity_id = ${id} and action = 'booking.confirmed'`)).toHaveLength(0);
  });

  // R-10/AK1 (plan phase 5, T8): every public operation of the bookings module is listed here with what it may do.
  // A new operation fails this test until it is added, and one that changes an existing booking gets the login check.
  const OPERATIONS = {
    bookingOptions: "client reads the free times",
    createBooking: "client creates a new booking",
    ownerOverview: "owner reads (Z-2/AK1)",
    bookingDetail: "owner reads (Z-2/AK1)",
    bookingNames: "owner reads (Z-2/AK1)",
    confirmBooking: "owner changes an existing booking",
    cancelBooking: "owner changes an existing booking",
    updateBooking: "owner changes an existing booking",
    createManualBooking: "owner creates a new booking (Z-2/AK1)",
    addBlock: "owner adds a block (Z-2/AK1)",
    removeBlock: "owner removes a block (Z-2/AK1)",
    saveSchedule: "owner saves the schedule (Z-2/AK1, M-7/AK3)",
    ownerBlocks: "owner reads (Z-2/AK1)",
    deleteBooking: "owner changes an existing booking",
    cancelRange: "owner changes an existing booking",
    deleteRange: "owner changes an existing booking",
    assignClient: "owner changes an existing booking",
    clientBookings: "owner reads (Z-2/AK1, M-6/AK7)",
    clientsWithBookings: "owner reads (Z-2/AK1, M-6/AK9)",
  } as const;
  const CHANGES_EXISTING = {
    confirmBooking: (token: string | undefined, id: string) => bookingsModule.confirmBooking(token, id),
    cancelBooking: (token: string | undefined, id: string) => bookingsModule.cancelBooking(token, { bookingId: id, version: 1, cancelledBy: "owner" }),
    updateBooking: (token: string | undefined, id: string) =>
      bookingsModule.updateBooking(token, {
        bookingId: id,
        version: 1,
        fields: { serviceId: SERVICE_ID, location: "studio", date: "2026-11-12", time: "11:30", name: "Jiné Jméno", phone: "777 000 003" },
      }),
    deleteBooking: (token: string | undefined, id: string) => bookingsModule.deleteBooking(token, { bookingId: id, version: 1, confirm: "any" }),
    cancelRange: (token: string | undefined) => bookingsModule.cancelRange(token, { range: { from: "2026-11-12" }, confirm: "any" }),
    deleteRange: (token: string | undefined) => bookingsModule.deleteRange(token, { range: { from: "2026-11-12" }, confirm: "any" }),
    assignClient: (token: string | undefined, id: string) => bookingsModule.assignClient(token, { bookingId: id, version: 1, client: "new" }),
  } satisfies Partial<Record<keyof typeof OPERATIONS, unknown>>;

  test("R-10/AK1 every operation that changes an existing booking needs the owner's login and changes nothing without it", async () => {
    expect(Object.keys(bookingsModule).sort()).toEqual(Object.keys(OPERATIONS).sort());
    expect(Object.keys(CHANGES_EXISTING).sort()).toEqual(
      Object.entries(OPERATIONS)
        .filter(([, does]) => does.includes("changes an existing booking"))
        .map(([name]) => name)
        .sort(),
    );

    const id = await newBooking();
    for (const [name, change] of Object.entries(CHANGES_EXISTING)) {
      for (const token of [undefined, "", "made-up-token"]) {
        expect(await change(token, id), `${name} ${token}`).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      }
    }
    expect(await rows(sql`select status from bookings where id = ${id}`)).toEqual([{ status: "pending" }]);
    expect(await rows(sql`select action from audit_log where entity_id = ${id}`)).toEqual([{ action: "booking.created" }]);
  });

  test("M-2/AK1 the owner sees bookings with their status", async () => {
    const id = await newBooking();
    const result = await ownerOverview(await signIn(), { view: "week", date: "2026-11-12" });
    expect(result.ok && result.data.bookings.find((b) => b.id === id)).toMatchObject({ customerName: "Test Klient", status: "pending" });
  });

  test("M-3/AK1 L-1/AK2 confirming a pending booking sets it confirmed and writes who, before and after", async () => {
    const id = await newBooking();
    expect(await confirmBooking(await signIn(), id)).toEqual({ ok: true, data: null });

    const [booking] = await rows(sql`select status from bookings where id = ${id}`);
    expect(booking.status).toBe("confirmed");
    const entries = await rows(sql`select actor, before, after from audit_log where entity_id = ${id} and action = 'booking.confirmed'`);
    expect(entries).toEqual([{ actor: "owner", before: { status: "pending" }, after: { status: "confirmed" } }]);
  });

  test("M-3/AK4 two confirmations at the same time write one confirmation and one audit entry", async () => {
    const id = await newBooking();
    const token = await signIn();
    const results = await Promise.all([confirmBooking(token, id), confirmBooking(token, id)]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.error === "NOT_PENDING")).toHaveLength(1);
    expect(await rows(sql`select 1 from audit_log where entity_id = ${id} and action = 'booking.confirmed'`)).toHaveLength(1);
  });

  test("confirming a booking that does not exist returns BOOKING_NOT_FOUND", async () => {
    const token = await signIn();
    expect(await confirmBooking(token, randomUUID())).toEqual({ ok: false, error: "BOOKING_NOT_FOUND" });
    expect(await confirmBooking(token, "not-a-uuid")).toEqual({ ok: false, error: "BOOKING_NOT_FOUND" });
  });
});

describe("owner overview", () => {
  // Rows written straight into the table: past days and a clock change, which the booking form cannot reach.
  async function insertBooking(startsAt: string, endsAt: string, name: string, status = "pending") {
    const [row] = await rows(sql`
      insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at,
        customer_name, customer_phone, status, location, form_token)
      values (${SERVICE_ID}, 'Test služba', 30, 500, ${startsAt}, ${endsAt}, ${name}, '777 000 002', ${status}, 'studio', ${randomUUID()})
      returning id`);
    return String(row.id);
  }
  const ids = (list: { id: string }[]) => list.map((b) => b.id);

  test("M-1/AK1 the bar lists every pending booking whatever week is shown, oldest first; a confirmed one leaves it", async () => {
    const later = await newBooking("13:00");
    const earlier = await newBooking("11:00");
    const token = await signIn();

    const result = await ownerOverview(token, { view: "week", date: "2027-06-07" });
    if (!result.ok) throw new Error(result.error);
    const pending = ids(result.data.pending);
    expect(pending.indexOf(earlier)).toBeGreaterThanOrEqual(0);
    expect(pending.indexOf(earlier)).toBeLessThan(pending.indexOf(later));
    expect(result.data.bookings.map((b) => b.id)).not.toContain(earlier);
    expect(result.data.pending.every((b) => b.status === "pending")).toBe(true);

    await confirmBooking(token, earlier);
    const after = await ownerOverview(token, { view: "week", date: "2027-06-07" });
    expect(after.ok && ids(after.data.pending)).not.toContain(earlier);
    expect(after.ok && ids(after.data.pending)).toContain(later);
  });

  test("M-2/AK3 the week runs Monday to Sunday with bookings of every state and the blocks; the day view shows one day", async () => {
    const pending = await newBooking("11:00");
    const cancelled = await newBooking("13:00");
    await getDb().execute(sql`update bookings set status = 'cancelled', cancelled_by = 'owner' where id = ${cancelled}`);
    const [block] = await rows(sql`insert into blocks (starts_at, ends_at) values ('2026-11-12T14:00:00+01:00', '2026-11-12T15:00:00+01:00') returning id`);
    try {
      const token = await signIn();
      const week = await ownerOverview(token, { view: "week", date: "2026-11-12" });
      if (!week.ok) throw new Error(week.error);
      expect(week.data.days).toEqual(["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"]);
      expect(week.data).toMatchObject({ view: "week", previous: "2026-11-02", next: "2026-11-16" });
      expect(week.data.bookings.filter((b) => [pending, cancelled].includes(b.id)).map((b) => b.status)).toEqual(["pending", "cancelled"]);
      expect(week.data.blocks).toContainEqual({ startsAt: new Date("2026-11-12T13:00:00Z"), endsAt: new Date("2026-11-12T14:00:00Z") });

      const day = await ownerOverview(token, { view: "day", date: "2026-11-13" });
      if (!day.ok) throw new Error(day.error);
      expect(day.data).toMatchObject({ view: "day", days: ["2026-11-13"], previous: "2026-11-12", next: "2026-11-14" });
      expect(ids(day.data.bookings)).not.toContain(pending);

      // An unknown view means the week, an unknown day means today in Prague.
      const fallback = await ownerOverview(token, { view: "měsíc", date: "2026-02-30" }, () => new Date("2026-11-12T10:00:00Z"));
      expect(fallback.ok && fallback.data.days[0]).toBe("2026-11-09");
    } finally {
      await getDb().execute(sql`delete from blocks where id = ${String(block.id)}`);
    }
  });

  test("M-2/AK3 the days of a clock change are whole Prague days: 25 hours on 2026-10-25", async () => {
    // 00:30 on Sunday is still summer time (UTC+2), 23:00 is winter time (UTC+1); 00:30 on Monday is the next week.
    const name = `Prehled ${randomUUID().slice(0, 8)}`;
    const early = await insertBooking("2026-10-25T00:30:00+02:00", "2026-10-25T01:00:00+02:00", name);
    const late = await insertBooking("2026-10-25T23:00:00+01:00", "2026-10-25T23:30:00+01:00", name);
    const monday = await insertBooking("2026-10-26T00:30:00+01:00", "2026-10-26T01:00:00+01:00", name);
    try {
      const token = await signIn();
      for (const view of ["week", "day"]) {
        const result = await ownerOverview(token, { view, date: "2026-10-25" });
        if (!result.ok) throw new Error(result.error);
        expect(ids(result.data.bookings).filter((id) => [early, late, monday].includes(id)), view).toEqual([early, late]);
      }
      const next = await ownerOverview(token, { view: "day", date: "2026-10-26" });
      expect(next.ok && ids(next.data.bookings).filter((id) => [early, late, monday].includes(id))).toEqual([monday]);
    } finally {
      await getDb().execute(sql`delete from bookings where customer_name = ${name}`);
    }
  });

  test("R-17/AK1 a pending booking whose time has passed stays pending and stays in the bar", async () => {
    const name = `Minula ${randomUUID().slice(0, 8)}`;
    const past = await insertBooking("2026-10-26T09:00:00+01:00", "2026-10-26T10:00:00+01:00", name);
    try {
      // Reading the offer and the overview long after the time changes nothing (no automatic cancelling).
      await bookingOptions(SERVICE_ID, "studio", undefined, new Date("2026-12-01T10:00:00Z"));
      const result = await ownerOverview(await signIn(), {}, () => new Date("2026-12-01T10:00:00Z"));
      expect(result.ok && result.data.pending.find((b) => b.id === past)).toMatchObject({ status: "pending" });
      expect(await rows(sql`select status from bookings where id = ${past}`)).toEqual([{ status: "pending" }]);
    } finally {
      await getDb().execute(sql`delete from bookings where customer_name = ${name}`);
    }
  });
});

describe("booking detail and cancelling", () => {
  const PERSONAL = ["customerName", "customerPhone", "customerAddress", "note"];
  const timesOn12th = async () => {
    const options = await bookingOptions(SERVICE_ID, "studio", "2026-11-12", NOW);
    if (!options.ok) throw new Error(options.error);
    return options.data.times;
  };
  const detail = async (token: string, id: string) => {
    const result = await bookingDetail(token, id);
    if (!result.ok) throw new Error(result.error);
    return result.data;
  };

  test("M-3/AK2 M-3/AK5 cancelling on the client's wish frees the time and saves status, who cancelled and the audit entry", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();
    expect(await timesOn12th()).not.toContain("11:00");
    const before = await detail(token, id);
    expect(before).toMatchObject({ status: "pending", cancelledBy: null, source: "web", version: 1, customerName: "Test Klient" });

    expect(await cancelBooking(token, { bookingId: id, version: String(before.version), cancelledBy: "client" })).toEqual({ ok: true, data: null });

    expect(await detail(token, id)).toMatchObject({ status: "cancelled", cancelledBy: "client", version: 2 });
    expect(await timesOn12th()).toContain("11:00");
    const entries = await rows(sql`select actor, before, after from audit_log where entity_id = ${id} and action = 'booking.cancelled'`);
    expect(entries).toEqual([{ actor: "owner", before: { status: "pending" }, after: { status: "cancelled", cancelledBy: "client" } }]);
    for (const key of PERSONAL) expect(JSON.stringify(entries)).not.toContain(key);
  });

  test("M-3/AK5 without a reason nothing is cancelled; a cancelled booking cannot be confirmed or cancelled again", async () => {
    const id = await newBooking();
    const token = await signIn();
    for (const cancelledBy of [undefined, "", "someone"]) {
      expect(await cancelBooking(token, { bookingId: id, version: 1, cancelledBy }), String(cancelledBy)).toEqual({ ok: false, error: "CANCEL_REASON_MISSING" });
    }
    expect(await rows(sql`select status, cancelled_by from bookings where id = ${id}`)).toEqual([{ status: "pending", cancelled_by: null }]);

    expect((await cancelBooking(token, { bookingId: id, version: 1, cancelledBy: "owner" })).ok).toBe(true);
    expect(await confirmBooking(token, id)).toEqual({ ok: false, error: "NOT_PENDING" });
    expect(await confirmBooking(token, id, 2)).toEqual({ ok: false, error: "NOT_PENDING" });
    expect(await cancelBooking(token, { bookingId: id, version: 2, cancelledBy: "client" })).toEqual({ ok: false, error: "ALREADY_CANCELLED" });

    expect(await rows(sql`select status, cancelled_by from bookings where id = ${id}`)).toEqual([{ status: "cancelled", cancelled_by: "owner" }]);
    expect(await rows(sql`select action from audit_log where entity_id = ${id} order by id`)).toEqual([{ action: "booking.created" }, { action: "booking.cancelled" }]);
  });

  test("M-3/AK5 the database refuses a cancelled booking without who cancelled, and who cancelled without cancelling", async () => {
    const id = await newBooking();
    // 23514 = check_violation (PostgreSQL error codes)
    await expect(getDb().execute(sql`update bookings set status = 'cancelled' where id = ${id}`)).rejects.toMatchObject({ cause: { code: "23514" } });
    await expect(getDb().execute(sql`update bookings set cancelled_by = 'owner' where id = ${id}`)).rejects.toMatchObject({ cause: { code: "23514" } });
    await expect(getDb().execute(sql`update bookings set status = 'cancelled', cancelled_by = 'robot' where id = ${id}`)).rejects.toMatchObject({ cause: { code: "23514" } });
  });

  test("M-3/AK8 a form opened before the booking changed changes nothing and says so", async () => {
    const id = await newBooking();
    const token = await signIn();
    const opened = await detail(token, id);
    // Meanwhile the booking is confirmed from the bar (no version there, M-3/AK4).
    expect((await confirmBooking(token, id)).ok).toBe(true);

    expect(await cancelBooking(token, { bookingId: id, version: opened.version, cancelledBy: "owner" })).toEqual({ ok: false, error: "STALE" });
    expect(await detail(token, id)).toMatchObject({ status: "confirmed", cancelledBy: null, version: 2 });

    const other = await newBooking("13:00");
    for (const version of [2, 0, Number.NaN]) {
      expect(await confirmBooking(token, other, version), String(version)).toEqual({ ok: false, error: "STALE" });
    }
    expect(await cancelBooking(token, { bookingId: other, version: "abc", cancelledBy: "owner" })).toEqual({ ok: false, error: "STALE" });
    expect(await detail(token, other)).toMatchObject({ status: "pending", version: 1 });
    expect(await confirmBooking(token, other, 1)).toEqual({ ok: true, data: null });
    expect(await rows(sql`select action from audit_log where entity_id = ${other} order by id`)).toEqual([{ action: "booking.created" }, { action: "booking.confirmed" }]);
  });

  test("confirming and cancelling one booking at the same time: one of them wins and the audit matches it", async () => {
    for (let round = 0; round < 3; round += 1) {
      const id = await newBooking(`1${round + 1}:00`);
      const token = await signIn();
      const [confirmed, cancelled] = await Promise.all([
        confirmBooking(token, id, 1),
        cancelBooking(token, { bookingId: id, version: 1, cancelledBy: "owner" }),
      ]);
      expect([confirmed.ok, cancelled.ok].filter(Boolean)).toHaveLength(1);
      const [state] = await rows(sql`select status from bookings where id = ${id}`);
      const actions = (await rows(sql`select action from audit_log where entity_id = ${id} order by id`)).map((row) => row.action);
      if (confirmed.ok) {
        expect(cancelled).toEqual({ ok: false, error: "STALE" });
        expect(state.status).toBe("confirmed");
        expect(actions).toEqual(["booking.created", "booking.confirmed"]);
      } else {
        expect(confirmed).toEqual({ ok: false, error: "NOT_PENDING" });
        expect(state.status).toBe("cancelled");
        expect(actions).toEqual(["booking.created", "booking.cancelled"]);
      }
    }
  });

  test("an unknown or malformed ID is BOOKING_NOT_FOUND; without a login the detail is NOT_LOGGED_IN", async () => {
    const id = await newBooking();
    const token = await signIn();
    expect(await bookingDetail(token, randomUUID())).toEqual({ ok: false, error: "BOOKING_NOT_FOUND" });
    expect(await bookingDetail(token, "not-a-uuid")).toEqual({ ok: false, error: "BOOKING_NOT_FOUND" });
    expect(await cancelBooking(token, { bookingId: randomUUID(), version: 1, cancelledBy: "owner" })).toEqual({ ok: false, error: "BOOKING_NOT_FOUND" });
    for (const missing of [undefined, "", "made-up-token"]) expect(await bookingDetail(missing, id)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
  });
});

describe("editing a booking", () => {
  const PERSONAL = ["customerName", "customerPhone", "customerAddress", "note"];
  type Fields = { serviceId: string; location: string; date: string; time: string; name: string; phone: string; address?: string; note?: string };
  const pragueLocal = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Prague",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  // The booking's current fields as the detail form sends them, with overrides.
  async function fieldsOf(token: string, id: string, overrides: Partial<Fields> = {}): Promise<Fields> {
    const result = await bookingDetail(token, id);
    if (!result.ok) throw new Error(result.error);
    const b = result.data;
    const local = pragueLocal.format(b.startsAt); // "2026-11-12, 11:00"
    return {
      serviceId: b.serviceId,
      location: b.location,
      date: local.slice(0, 10),
      time: local.slice(12, 17),
      name: b.customerName,
      phone: b.customerPhone,
      address: b.customerAddress ?? "",
      note: b.note ?? "",
      ...overrides,
    };
  }
  const versionOf = async (id: string) => Number((await rows(sql`select version from bookings where id = ${id}`))[0].version);
  const update = async (token: string, id: string, overrides: Partial<Fields>, confirm?: string) =>
    updateBooking(token, { bookingId: id, version: await versionOf(id), confirm, fields: await fieldsOf(token, id, overrides) }, () => NOW);
  // A raw query returns times as text.
  const instant = (value: unknown) => new Date(String(value));
  const startOf = async (id: string) => instant((await rows(sql`select starts_at from bookings where id = ${id}`))[0].starts_at).toISOString();
  const auditOf = (id: string) => rows(sql`select action, before, after from audit_log where entity_id = ${id} order by id`);
  const saved = (changed: boolean) => ({ ok: true, data: { status: "saved", changed } });

  test("M-3/AK3 M-3/AK9 moving a booking by 30 minutes inside its own time saves it; the audit names changed personal fields without values", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();

    expect(await update(token, id, { time: "11:30" })).toEqual(saved(true));
    expect(await startOf(id)).toBe("2026-11-12T10:30:00.000Z");
    expect(await versionOf(id)).toBe(2);

    expect(await update(token, id, { phone: "777 000 444", note: "Dvě osoby" })).toEqual(saved(true));
    const entries = await auditOf(id);
    expect(entries.slice(1)).toEqual([
      { action: "booking.updated", before: { startsAt: "2026-11-12T10:00:00.000Z" }, after: { startsAt: "2026-11-12T10:30:00.000Z" } },
      { action: "booking.updated", before: {}, after: { changedPersonal: "customerPhone,note" } },
    ]);
    // Only the edits here: booking.created still carries the name until step 8 of plan phase 6 removes it (M-11/AK2).
    const edits = entries.slice(1);
    const stored = JSON.stringify(edits);
    for (const value of ["777 000 444", "Dvě osoby", "Test Klient"]) expect(stored).not.toContain(value);
    for (const entry of edits) {
      for (const key of PERSONAL) expect(Object.keys({ ...(entry.before as object), ...(entry.after as object) }), String(entry.action)).not.toContain(key);
    }
    expect(await rows(sql`select customer_phone, note from bookings where id = ${id}`)).toEqual([{ customer_phone: "777 000 444", note: "Dvě osoby" }]);
  });

  test("M-3/AK6 the same service keeps the saved snapshot, a new one saves its own; saving without a change writes nothing", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();
    // The service was renamed after booking: the booking keeps the old name (R-13).
    await getDb().execute(sql`update bookings set service_name = 'Původní název' where id = ${id}`);
    const [other] = await rows(sql`insert into services (name, description, duration_minutes, price_czk)
      values (${`Úprava ${randomUUID().slice(0, 8)}`}, 'Služba testu úprav.', 30, 450) returning id, name`);
    try {
      expect(await update(token, id, { time: "13:00" })).toEqual(saved(true));
      expect(await rows(sql`select service_name, service_duration_minutes from bookings where id = ${id}`)).toEqual([
        { service_name: "Původní název", service_duration_minutes: 60 },
      ]);

      const before = await auditOf(id);
      expect(await update(token, id, {})).toEqual(saved(false));
      expect(await versionOf(id)).toBe(2);
      expect(await auditOf(id)).toEqual(before);

      expect(await update(token, id, { serviceId: String(other.id) })).toEqual(saved(true));
      const [row] = await rows(sql`select service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at from bookings where id = ${id}`);
      expect(row).toMatchObject({ service_id: other.id, service_name: other.name, service_duration_minutes: 30, service_price_czk: 450 });
      expect(instant(row.ends_at).getTime() - instant(row.starts_at).getTime()).toBe(30 * 60_000);
      // Name, length and price before and after (spec M-3/AK6 changed by Tomáš 2026-11-10, question 83).
      expect((await auditOf(id)).at(-1)).toEqual({
        action: "booking.updated",
        before: { serviceName: "Původní název", serviceId: SERVICE_ID, serviceDurationMinutes: "60", servicePriceCzk: "700" },
        after: { serviceName: other.name, serviceId: String(other.id), serviceDurationMinutes: "30", servicePriceCzk: "450" },
      });
    } finally {
      await getDb().execute(sql`delete from bookings where service_id = ${String(other.id)}`);
      await getDb().execute(sql`delete from services where id = ${String(other.id)}`);
    }
  });

  test("M-3/AK6 a switch to another service of the same name, length and price still writes which service (question 83)", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();
    const [twin] = await rows(sql`insert into services (name, description, duration_minutes, price_czk)
      select name, 'Dvojče služby testu úprav.', duration_minutes, price_czk from services where id = ${SERVICE_ID} returning id`);
    try {
      expect(await update(token, id, { serviceId: String(twin.id) })).toEqual(saved(true));
      expect((await auditOf(id)).at(-1)).toEqual({ action: "booking.updated", before: { serviceId: SERVICE_ID }, after: { serviceId: String(twin.id) } });
    } finally {
      await getDb().execute(sql`delete from bookings where service_id = ${String(twin.id)}`);
      await getDb().execute(sql`delete from services where id = ${String(twin.id)}`);
    }
  });

  test("R-07/AK1 R-07/AK3 an edit breaking a rule saves nothing until sent again with the same fingerprint; another change asks again", async () => {
    const id = await newBooking("13:00");
    const token = await signIn();

    const asked = await update(token, id, { time: "09:15" });
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    expect(asked.data.violations).toEqual(["NOT_ON_GRID"]);
    expect(await startOf(id)).toBe("2026-11-12T12:00:00.000Z");

    // Other values or a forged fingerprint: asked again, nothing saved.
    const others: Partial<Fields>[] = [{ time: "09:45" }, { time: "16:30" }, { location: "client_home", address: "Dlouhá 1, Praha", time: "09:15" }];
    for (const overrides of others) {
      const again = await update(token, id, overrides, asked.data.fingerprint);
      expect(again.ok && again.data.status, JSON.stringify(overrides)).toBe("needs_confirmation");
    }
    const forged = await update(token, id, { time: "09:15" }, "forged");
    expect(forged.ok && forged.data.status).toBe("needs_confirmation");
    expect(await startOf(id)).toBe("2026-11-12T12:00:00.000Z");

    expect(await update(token, id, { time: "09:15" }, asked.data.fingerprint)).toEqual(saved(true));
    expect(await startOf(id)).toBe("2026-11-12T08:15:00.000Z");

    // Outside the hours and after the furthest day: both named.
    const far = await update(token, id, { date: "2027-06-07", time: "18:00" });
    expect(far.ok && far.data.status === "needs_confirmation" && far.data.violations).toEqual(["TOO_FAR_AHEAD", "OUTSIDE_HOURS"]);
  });

  test("R-07/AK3 the client's fields of an edit changed after the warning ask again (T3, Codex review of phase 6)", async () => {
    const id = await newBooking("13:00");
    const token = await signIn();
    const asked = await update(token, id, { time: "09:15" });
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    for (const overrides of [{ name: "Jiná Klientka" }, { phone: "777 999 888" }, { note: "Jiná poznámka" }] as Partial<Fields>[]) {
      const again = await update(token, id, { time: "09:15", ...overrides }, asked.data.fingerprint);
      expect(again.ok && again.data.status, JSON.stringify(overrides)).toBe("needs_confirmation");
    }
    expect(await startOf(id)).toBe("2026-11-12T12:00:00.000Z");
  });

  test("R-07/AK3 a booking that appears between the warning and the confirmation and overlaps the time stops the edit", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();
    const asked = await update(token, id, { time: "15:15" });
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));

    await newBooking("15:00");
    expect(await update(token, id, { time: "15:15" }, asked.data.fingerprint)).toEqual({ ok: false, error: "SLOT_TAKEN" });
    expect(await startOf(id)).toBe("2026-11-12T10:00:00.000Z");
  });

  test("R-07/AK2 an edit overlapping another booking is refused, with or without a confirmation", async () => {
    await newBooking("11:00");
    const id = await newBooking("13:00");
    const token = await signIn();
    expect(await update(token, id, { time: "11:30" })).toEqual({ ok: false, error: "SLOT_TAKEN" });
    expect(await update(token, id, { time: "10:30" }, "anything")).toEqual({ ok: false, error: "SLOT_TAKEN" });
    expect(await startOf(id)).toBe("2026-11-12T12:00:00.000Z");
    expect((await auditOf(id)).map((entry) => entry.action)).toEqual(["booking.created"]);
  });

  test("R-07/AK4 an edit to a time that does not exist once in Prague is refused, also with a confirmation", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();
    // 2027-03-28: 2:00–3:00 is skipped; 2026-10-25: 2:00–3:00 happens twice.
    expect(await update(token, id, { date: "2027-03-28", time: "02:30" })).toEqual({ ok: false, error: "TIME_NOT_OFFERED" });
    expect(await update(token, id, { date: "2026-10-25", time: "02:30" }, "anything")).toEqual({ ok: false, error: "TIME_NOT_OFFERED" });
    expect(await startOf(id)).toBe("2026-11-12T10:00:00.000Z");
  });

  test("M-3/AK5 M-3/AK8 a cancelled booking cannot be edited and an edit from an older version changes nothing", async () => {
    const cancelled = await newBooking("11:00");
    const token = await signIn();
    const fields = await fieldsOf(token, cancelled, { time: "11:30" });
    await cancelBooking(token, { bookingId: cancelled, version: 1, cancelledBy: "owner" });
    expect(await updateBooking(token, { bookingId: cancelled, version: 2, fields })).toEqual({ ok: false, error: "ALREADY_CANCELLED" });

    const id = await newBooking("13:00");
    const stale = await fieldsOf(token, id, { time: "13:30" });
    await confirmBooking(token, id);
    expect(await updateBooking(token, { bookingId: id, version: 1, fields: stale })).toEqual({ ok: false, error: "STALE" });
    expect(await startOf(id)).toBe("2026-11-12T12:00:00.000Z");
  });

  test("the fields are checked as for the client: phone, address at the client, place, time on 5 minutes, an existing service", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();
    expect(await update(token, id, { phone: "12345" })).toEqual({ ok: false, error: "INVALID_PHONE" });
    expect(await update(token, id, { location: "client_home", address: "" })).toEqual({ ok: false, error: "INVALID_ADDRESS" });
    expect(await update(token, id, { location: "garden" })).toEqual({ ok: false, error: "INVALID_LOCATION" });
    expect(await update(token, id, { time: "11:03" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await update(token, id, { name: "" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await update(token, id, { serviceId: randomUUID() })).toEqual({ ok: false, error: "SERVICE_NOT_FOUND" });
    // An address sent for the studio is not stored (F-4/AK1).
    expect(await update(token, id, { address: "Nikde 1, Praha" })).toEqual(saved(false));
    expect(await rows(sql`select customer_address from bookings where id = ${id}`)).toEqual([{ customer_address: null }]);
  });

  test("confirming, cancelling and editing one booking at the same time: exactly one wins and the audit matches it", async () => {
    for (let round = 0; round < 3; round += 1) {
      const id = await newBooking(`1${round + 1}:00`);
      const token = await signIn();
      const fields = await fieldsOf(token, id, { time: `1${round + 1}:30` });
      const [confirmed, cancelled, edited] = await Promise.all([
        confirmBooking(token, id, 1),
        cancelBooking(token, { bookingId: id, version: 1, cancelledBy: "owner" }),
        updateBooking(token, { bookingId: id, version: 1, fields }),
      ]);
      expect([confirmed.ok, cancelled.ok, edited.ok].filter(Boolean)).toHaveLength(1);
      const [state] = await rows(sql`select status, version from bookings where id = ${id}`);
      const actions = (await auditOf(id)).map((entry) => entry.action);
      expect(state.version).toBe(2);
      expect(actions).toHaveLength(2);
      if (confirmed.ok) expect([state.status, actions[1]]).toEqual(["confirmed", "booking.confirmed"]);
      if (cancelled.ok) expect([state.status, actions[1]]).toEqual(["cancelled", "booking.cancelled"]);
      if (edited.ok) expect([state.status, actions[1]]).toEqual(["pending", "booking.updated"]);
    }
  });

  test("M-3/AK7 confirming, cancelling, editing and deleting one booking at the same time: exactly one wins and the audit matches it", async () => {
    for (let round = 0; round < 4; round += 1) {
      const id = await newBooking(`1${round + 1}:00`);
      const token = await signIn();
      const fields = await fieldsOf(token, id, { time: `1${round + 1}:30` });
      const asked = await deleteBooking(token, { bookingId: id, version: 1 });
      if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
      const [confirmed, cancelled, edited, deleted] = await Promise.all([
        confirmBooking(token, id, 1),
        cancelBooking(token, { bookingId: id, version: 1, cancelledBy: "owner" }),
        updateBooking(token, { bookingId: id, version: 1, fields }),
        deleteBooking(token, { bookingId: id, version: 1, confirm: asked.data.fingerprint }),
      ]);
      expect([confirmed.ok, cancelled.ok, edited.ok, deleted.ok].filter(Boolean)).toHaveLength(1);
      const state = await rows(sql`select status, version from bookings where id = ${id}`);
      const actions = (await auditOf(id)).map((entry) => entry.action);
      expect(actions).toHaveLength(2);
      if (deleted.ok) expect([state, actions[1]]).toEqual([[], "booking.deleted"]);
      else expect(state[0].version).toBe(2);
      if (confirmed.ok) expect([state[0].status, actions[1]]).toEqual(["confirmed", "booking.confirmed"]);
      if (cancelled.ok) expect([state[0].status, actions[1]]).toEqual(["cancelled", "booking.cancelled"]);
      if (edited.ok) expect([state[0].status, actions[1]]).toEqual(["pending", "booking.updated"]);
    }
  });
});

describe("the owner's own booking", () => {
  type Fields = { serviceId: string; location: string; date: string; time: string; name: string; phone: string; address?: string; note?: string; formToken: string };
  const fieldsFor = (overrides: Partial<Fields> = {}): Fields => ({
    serviceId: SERVICE_ID,
    location: "studio",
    date: "2026-11-12",
    time: "11:00",
    name: "Ruční Klient",
    phone: "777 000 555",
    note: "",
    formToken: randomUUID(),
    ...overrides,
  });
  const write = (token: string | undefined, fields: Fields, confirm?: string) => createManualBooking(token, { confirm, fields }, () => NOW);
  const onTheDay = () =>
    rows(sql`select status, source, customer_name from bookings where starts_at >= '2026-11-12' and starts_at < '2026-11-13' order by starts_at`);
  const savedId = (result: Awaited<ReturnType<typeof write>>) => {
    if (!result.ok || result.data.status !== "saved") throw new Error(JSON.stringify(result));
    return result.data.bookingId;
  };

  test("M-4/AK1 a booking written by the owner is confirmed, hers, with the client's fields and an audit entry without personal data", async () => {
    const token = await signIn();
    const fields = fieldsFor({ location: "client_home", address: "Dlouhá 12, Praha", note: "Zvonek nefunguje", phone: "+420 777 000 555" });
    const id = savedId(await write(token, fields));

    expect(await rows(sql`select status, source, customer_name, customer_phone, customer_address, note, location from bookings where id = ${id}`)).toEqual([
      {
        status: "confirmed",
        source: "owner",
        customer_name: "Ruční Klient",
        customer_phone: "777 000 555",
        customer_address: "Dlouhá 12, Praha",
        note: "Zvonek nefunguje",
        location: "client_home",
      },
    ]);
    const [{ starts_at }] = await rows(sql`select starts_at from bookings where id = ${id}`);
    expect(new Date(String(starts_at)).toISOString()).toBe("2026-11-12T10:00:00.000Z");

    const audit = await rows(sql`select action, actor, before, after from audit_log where entity_id = ${id}`);
    expect(audit).toEqual([
      {
        action: "booking.created",
        actor: "owner",
        before: null,
        after: { status: "confirmed", source: "owner", serviceId: SERVICE_ID, startsAt: "2026-11-12T10:00:00.000Z", location: "client_home" },
      },
    ]);
    for (const value of ["Ruční Klient", "777 000 555", "Dlouhá 12", "Zvonek"]) expect(JSON.stringify(audit)).not.toContain(value);
  });

  test("M-4/AK1 the same form sent twice, also at the same time, saves one booking", async () => {
    const token = await signIn();
    const fields = fieldsFor();
    const first = savedId(await write(token, fields));
    expect(savedId(await write(token, fields))).toBe(first);

    const parallel = fieldsFor({ time: "14:00" });
    const ids = (await Promise.all([write(token, parallel), write(token, parallel), write(token, parallel)])).map(savedId);
    expect(new Set(ids).size).toBe(1);
    expect(await onTheDay()).toHaveLength(2);
    expect(await rows(sql`select 1 from audit_log where entity_id in (${first}, ${ids[0]})`)).toHaveLength(2);
  });

  test("M-4/AK1 Z-2/AK1 without a valid login nothing is written", async () => {
    for (const token of [undefined, "", "made-up-token"]) {
      expect(await write(token, fieldsFor())).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
    expect(await onTheDay()).toEqual([]);
  });

  test("M-4/AK1 the fields are checked as for the client: phone, address at the client, place, time on 5 minutes, service, form token", async () => {
    const token = await signIn();
    expect(await write(token, fieldsFor({ phone: "12345" }))).toEqual({ ok: false, error: "INVALID_PHONE" });
    expect(await write(token, fieldsFor({ location: "client_home", address: "" }))).toEqual({ ok: false, error: "INVALID_ADDRESS" });
    expect(await write(token, fieldsFor({ location: "garden" }))).toEqual({ ok: false, error: "INVALID_LOCATION" });
    expect(await write(token, fieldsFor({ time: "11:03" }))).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await write(token, fieldsFor({ name: "" }))).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await write(token, fieldsFor({ formToken: "not-a-token" }))).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await write(token, fieldsFor({ serviceId: randomUUID() }))).toEqual({ ok: false, error: "SERVICE_NOT_FOUND" });
    expect(await onTheDay()).toEqual([]);
    // An address sent for the studio is not stored (F-4/AK1).
    const id = savedId(await write(token, fieldsFor({ address: "Nikde 1, Praha" })));
    expect(await rows(sql`select customer_address from bookings where id = ${id}`)).toEqual([{ customer_address: null }]);
  });

  test("R-07/AK1 R-07/AK3 a booking breaking a rule saves nothing until sent again with the same fingerprint; another change asks again", async () => {
    const token = await signIn();
    const fields = fieldsFor({ time: "09:15" });
    const asked = await write(token, fields);
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    expect(asked.data.violations).toEqual(["NOT_ON_GRID"]);
    expect(await onTheDay()).toEqual([]);

    const others: Partial<Fields>[] = [{ time: "09:45" }, { time: "16:30" }, { location: "client_home", address: "Dlouhá 1, Praha" }, { formToken: randomUUID() }];
    for (const overrides of others) {
      const again = await write(token, { ...fields, ...overrides }, asked.data.fingerprint);
      expect(again.ok && again.data.status, JSON.stringify(overrides)).toBe("needs_confirmation");
    }
    const forged = await write(token, fields, "forged");
    expect(forged.ok && forged.data.status).toBe("needs_confirmation");
    expect(await onTheDay()).toEqual([]);

    savedId(await write(token, fields, asked.data.fingerprint));
    expect(await onTheDay()).toEqual([{ status: "confirmed", source: "owner", customer_name: "Ruční Klient" }]);

    // Without a broken rule it is saved without a warning; too far and outside the hours, or today: all named.
    savedId(await write(token, fieldsFor({ time: "13:00" })));
    const far = await write(token, fieldsFor({ date: "2027-06-07", time: "18:00" }));
    expect(far.ok && far.data.status === "needs_confirmation" && far.data.violations).toEqual(["TOO_FAR_AHEAD", "OUTSIDE_HOURS"]);
    const today = await write(token, fieldsFor({ date: "2026-11-07", time: "15:00" }));
    expect(today.ok && today.data.status === "needs_confirmation" && today.data.violations).toContain("BOOKING_CLOSED");
  });

  test("R-07/AK3 the client's fields changed after the warning ask again (T3: every sent value, Codex review of phase 6)", async () => {
    const token = await signIn();
    const fields = fieldsFor({ time: "09:15" });
    const asked = await write(token, fields);
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    for (const overrides of [{ name: "Jiná Klientka" }, { phone: "777 999 888" }, { note: "Jiná poznámka" }] as Partial<Fields>[]) {
      const again = await write(token, { ...fields, ...overrides }, asked.data.fingerprint);
      expect(again.ok && again.data.status, JSON.stringify(overrides)).toBe("needs_confirmation");
    }
    expect(await onTheDay()).toEqual([]);
  });

  test("R-07/AK2 a booking overlapping another booking is refused, with or without a confirmation", async () => {
    await newBooking("11:00");
    const token = await signIn();
    expect(await write(token, fieldsFor({ time: "11:30" }))).toEqual({ ok: false, error: "SLOT_TAKEN" });
    expect(await write(token, fieldsFor({ time: "10:30" }), "anything")).toEqual({ ok: false, error: "SLOT_TAKEN" });
    expect(await onTheDay()).toHaveLength(1);
  });

  test("R-07/AK3 a booking that appears between the warning and the confirmation and overlaps the time stops the owner's booking", async () => {
    const token = await signIn();
    const fields = fieldsFor({ time: "15:15" });
    const asked = await write(token, fields);
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    await newBooking("15:00");
    expect(await write(token, fields, asked.data.fingerprint)).toEqual({ ok: false, error: "SLOT_TAKEN" });
    expect(await onTheDay()).toEqual([{ status: "pending", source: "web", customer_name: "Test Klient" }]);
  });

  test("R-07/AK4 a time that does not exist once in Prague is refused, also with a confirmation", async () => {
    const token = await signIn();
    expect(await write(token, fieldsFor({ date: "2027-03-28", time: "02:30" }))).toEqual({ ok: false, error: "TIME_NOT_OFFERED" });
    expect(await write(token, fieldsFor({ date: "2026-10-25", time: "02:30" }), "anything")).toEqual({ ok: false, error: "TIME_NOT_OFFERED" });
    expect(await rows(sql`select 1 from bookings where customer_name = 'Ruční Klient'`)).toEqual([]);
  });
});

describe("blocks", () => {
  const part = (from: string, to: string, date = "2026-11-12") => ({ date, wholeDay: false, from, to });
  const block = (token: string | undefined, input: unknown, confirm?: string) => addBlock(token, { confirm, block: input });
  const blocksOnTheDay = () =>
    rows(sql`select id, to_char(starts_at at time zone 'Europe/Prague', 'HH24:MI') as "from", to_char(ends_at at time zone 'Europe/Prague', 'HH24:MI') as "to"
      from blocks where starts_at < '2026-11-13' and ends_at > '2026-11-12' order by starts_at, id`);
  const offered = async () => {
    const result = await bookingOptions(SERVICE_ID, "studio", "2026-11-12", NOW);
    if (!result.ok) throw new Error(result.error);
    return result.data.times;
  };
  const saved = { ok: true, data: { status: "saved" } };

  test("M-5/AK1 a blocked part of a day is not offered and refuses a booking; removed, it is offered again; both write the audit", async () => {
    const token = await signIn();
    expect(await offered()).toContain("14:00");
    expect(await block(token, part("14:00", "15:00"))).toEqual(saved);
    const [stored] = await blocksOnTheDay();
    expect(stored).toMatchObject({ from: "14:00", to: "15:00" });
    const id = String(stored.id);

    const times = await offered();
    for (const time of ["13:30", "14:00", "14:30"]) expect(times).not.toContain(time);
    expect(times).toContain("15:00");
    const refused = await createBooking(
      { serviceId: SERVICE_ID, location: "studio", date: "2026-11-12", time: "14:00", name: "Test Klient", phone: randomPhone(), formToken: randomUUID() },
      () => NOW,
      await bookingGuard(),
    );
    expect(refused).toEqual({ ok: false, error: "SLOT_TAKEN" });
    const listed = await ownerBlocks(token, () => NOW);
    expect(listed.ok && listed.data).toContainEqual({ id, startsAt: new Date("2026-11-12T13:00:00Z"), endsAt: new Date("2026-11-12T14:00:00Z") });

    expect(await removeBlock(token, id)).toEqual({ ok: true, data: null });
    expect(await blocksOnTheDay()).toEqual([]);
    expect(await offered()).toContain("14:00");
    expect(await rows(sql`select action, actor, before, after from audit_log where entity_id = ${id} order by id`)).toEqual([
      { action: "block.created", actor: "owner", before: null, after: { startsAt: "2026-11-12T13:00:00.000Z", endsAt: "2026-11-12T14:00:00.000Z" } },
      { action: "block.removed", actor: "owner", before: { startsAt: "2026-11-12T13:00:00.000Z", endsAt: "2026-11-12T14:00:00.000Z" }, after: null },
    ]);
    expect(await removeBlock(token, id)).toEqual({ ok: false, error: "BLOCK_NOT_FOUND" });
  });

  test("M-5/AK1 a whole day is blocked midnight to midnight in Prague, also on the days of a clock change (23 and 25 hours)", async () => {
    const token = await signIn();
    expect(await block(token, { date: "2026-11-12", wholeDay: true })).toEqual(saved);
    expect(await blocksOnTheDay()).toMatchObject([{ from: "00:00", to: "00:00" }]);
    expect(await offered()).toEqual([]);

    for (const [date, hours] of [["2027-03-28", 23], ["2026-10-25", 25]] as const) {
      expect(await block(token, { date, wholeDay: true })).toEqual(saved);
      const [row] = await rows(sql`select id, (extract(epoch from ends_at - starts_at) / 3600)::int as hours,
          to_char(starts_at at time zone 'Europe/Prague', 'YYYY-MM-DD HH24:MI') as "from", to_char(ends_at at time zone 'Europe/Prague', 'YYYY-MM-DD HH24:MI') as "to"
        from blocks where starts_at = (${date}::date)::timestamp at time zone 'Europe/Prague'`);
      expect(row, date).toMatchObject({ hours, from: `${date} 00:00` });
      expect((await removeBlock(token, String(row.id))).ok, date).toBe(true);
    }
  });

  test("M-5/AK2 a block ending before or when it starts is refused, also directly in the database; blocks may overlap each other", async () => {
    const token = await signIn();
    expect(await block(token, part("15:00", "14:00"))).toEqual({ ok: false, error: "BLOCK_ENDS_BEFORE_START" });
    expect(await block(token, part("15:00", "15:00"))).toEqual({ ok: false, error: "BLOCK_ENDS_BEFORE_START" });
    await expect(getDb().execute(sql`insert into blocks (starts_at, ends_at) values ('2026-11-12 15:00+01', '2026-11-12 15:00+01')`)).rejects.toMatchObject({
      cause: { code: "23514" },
    });
    expect(await blocksOnTheDay()).toEqual([]);

    expect(await block(token, part("14:00", "16:00"))).toEqual(saved);
    expect(await block(token, part("15:00", "17:00"))).toEqual(saved);
    expect(await blocksOnTheDay()).toMatchObject([{ from: "14:00", to: "16:00" }, { from: "15:00", to: "17:00" }]);
  });

  test("M-5/AK1 wrong input, a time that does not exist once and a missing login change nothing", async () => {
    const token = await signIn();
    for (const input of [{ date: "2026-11-12" }, part("14:03", "15:00"), part("14:00", ""), { date: "12.11.2026", wholeDay: true }, null]) {
      expect(await block(token, input), JSON.stringify(input)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
    expect(await block(token, part("02:30", "04:00", "2027-03-28"))).toEqual({ ok: false, error: "TIME_NOT_OFFERED" });
    expect(await block(token, part("01:00", "02:30", "2026-10-25"))).toEqual({ ok: false, error: "TIME_NOT_OFFERED" });
    expect(await removeBlock(token, "not-an-id")).toEqual({ ok: false, error: "BLOCK_NOT_FOUND" });

    const [stored] = await rows(sql`insert into blocks (starts_at, ends_at) values ('2026-11-12 14:00+01', '2026-11-12 15:00+01') returning id`);
    for (const missing of [undefined, "", "made-up-token"]) {
      expect(await block(missing, part("09:00", "10:00"))).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await removeBlock(missing, String(stored.id))).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await ownerBlocks(missing)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
    expect(await blocksOnTheDay()).toEqual([{ id: stored.id, from: "14:00", to: "15:00" }]);
  });

  test("R-14/AK1 a block over pending and confirmed bookings lists them and saves only after the confirmation; the bookings stay", async () => {
    const token = await signIn();
    const touching = await newBooking("09:00"); // ends 10:00, exactly when the block starts: not covered
    const pending = await newBooking("11:00");
    const confirmed = await newBooking("13:00");
    const cancelled = await newBooking("15:00");
    await confirmBooking(token, confirmed);
    await cancelBooking(token, { bookingId: cancelled, version: 1, cancelledBy: "client" });
    const states = () => rows(sql`select id, status, version from bookings where id in (${touching}, ${pending}, ${confirmed}, ${cancelled}) order by starts_at`);
    const before = await states();

    const asked = await block(token, part("10:00", "16:30"));
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    const phones = await rows(sql`select id, customer_phone from bookings where id in (${pending}, ${confirmed}) order by starts_at`);
    expect(asked.data.affected).toEqual([
      { id: pending, startsAt: new Date("2026-11-12T10:00:00Z"), endsAt: new Date("2026-11-12T11:00:00Z"), customerName: "Test Klient", customerPhone: phones[0].customer_phone },
      { id: confirmed, startsAt: new Date("2026-11-12T12:00:00Z"), endsAt: new Date("2026-11-12T13:00:00Z"), customerName: "Test Klient", customerPhone: phones[1].customer_phone },
    ]);
    expect(await blocksOnTheDay()).toEqual([]);

    // Another block, a forged fingerprint, or a booking changed meanwhile: asked again, nothing saved.
    for (const [input, confirm] of [[part("10:00", "16:00"), asked.data.fingerprint], [part("10:00", "16:30"), "forged"]] as const) {
      const again = await block(token, input, confirm);
      expect(again.ok && again.data.status, JSON.stringify(input)).toBe("needs_confirmation");
    }
    await confirmBooking(token, pending);
    const changed = await block(token, part("10:00", "16:30"), asked.data.fingerprint);
    if (!changed.ok || changed.data.status !== "needs_confirmation") throw new Error(JSON.stringify(changed));
    expect(await blocksOnTheDay()).toEqual([]);

    expect(await block(token, part("10:00", "16:30"), changed.data.fingerprint)).toEqual(saved);
    expect(await blocksOnTheDay()).toMatchObject([{ from: "10:00", to: "16:30" }]);
    expect(await states()).toEqual(before.map((row) => (row.id === pending ? { ...row, status: "confirmed", version: 2 } : row)));

    // A block covering no booking (cancelled ones do not count) is saved without asking.
    expect(await block(token, part("15:00", "16:00"))).toEqual(saved);
  });
});

// Makes the audit write of one booking fail, so the operation is rolled back in the middle (M-11/AK1, M-12/AK2).
async function withAuditOutage(entityId: string, work: () => Promise<unknown>) {
  await pool.query(`
    create or replace function owner_test_audit_outage() returns trigger language plpgsql as $$
    begin
      if new.entity_id::text = '${entityId}' then raise exception 'planted outage (test)'; end if;
      return new;
    end $$;
    drop trigger if exists owner_test_audit_outage on audit_log;
    create trigger owner_test_audit_outage before insert on audit_log for each row execute function owner_test_audit_outage();`);
  try {
    await work();
  } finally {
    await pool.query("drop trigger if exists owner_test_audit_outage on audit_log; drop function if exists owner_test_audit_outage();");
  }
}

describe("deleting a booking", () => {
  const PERSONAL = ["customerName", "customerPhone", "customerAddress", "note"];
  const timesOn12th = async () => {
    const options = await bookingOptions(SERVICE_ID, "studio", "2026-11-12", NOW);
    if (!options.ok) throw new Error(options.error);
    return options.data.times;
  };
  const ask = async (token: string, id: string, version = 1) => {
    const asked = await deleteBooking(token, { bookingId: id, version });
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    return asked.data.fingerprint;
  };
  const exists = async (id: string) => (await rows(sql`select 1 from bookings where id = ${id}`)).length === 1;

  test("M-11/AK1 deleting asks first; after the confirmation the booking is gone, its time offered again and the audit keeps date and time only", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();
    expect(await timesOn12th()).not.toContain("11:00");

    const fingerprint = await ask(token, id);
    expect(await exists(id)).toBe(true);
    const forged = await deleteBooking(token, { bookingId: id, version: 1, confirm: "forged" });
    expect(forged.ok && forged.data.status).toBe("needs_confirmation");
    expect(await exists(id)).toBe(true);

    expect(await deleteBooking(token, { bookingId: id, version: "1", confirm: fingerprint })).toEqual({ ok: true, data: { status: "deleted" } });
    expect(await exists(id)).toBe(false);
    expect(await timesOn12th()).toContain("11:00");
    const entries = await rows(sql`select actor, before, after from audit_log where entity_id = ${id} and action = 'booking.deleted'`);
    expect(entries).toEqual([
      { actor: "owner", before: { status: "pending", startsAt: "2026-11-12T10:00:00.000Z", location: "studio", serviceName: expect.any(String) }, after: null },
    ]);
    for (const key of PERSONAL) expect(JSON.stringify(entries)).not.toContain(key);
    expect(await deleteBooking(token, { bookingId: id, version: 1, confirm: fingerprint })).toEqual({ ok: false, error: "BOOKING_NOT_FOUND" });
  });

  test("M-11/AK1 a booking in any state can be deleted; one changed since the question is not deleted; no login deletes nothing", async () => {
    const token = await signIn();
    const cancelled = await newBooking("11:00");
    await cancelBooking(token, { bookingId: cancelled, version: 1, cancelledBy: "client" });
    expect((await deleteBooking(token, { bookingId: cancelled, version: 2, confirm: await ask(token, cancelled, 2) })).ok).toBe(true);
    expect(await exists(cancelled)).toBe(false);

    const changed = await newBooking("13:00");
    const fingerprint = await ask(token, changed);
    await confirmBooking(token, changed);
    expect(await deleteBooking(token, { bookingId: changed, version: 1, confirm: fingerprint })).toEqual({ ok: false, error: "STALE" });
    expect(await deleteBooking(token, { bookingId: changed, version: 2, confirm: fingerprint })).toMatchObject({ ok: true, data: { status: "needs_confirmation" } });
    expect(await deleteBooking(token, { bookingId: changed, version: "x", confirm: fingerprint })).toEqual({ ok: false, error: "STALE" });
    expect(await deleteBooking(token, { bookingId: "not-an-id", version: 2 })).toEqual({ ok: false, error: "BOOKING_NOT_FOUND" });
    expect(await deleteBooking(token, { bookingId: randomUUID(), version: 2 })).toEqual({ ok: false, error: "BOOKING_NOT_FOUND" });
    for (const missing of [undefined, "made-up-token"]) {
      expect(await deleteBooking(missing, { bookingId: changed, version: 2, confirm: fingerprint })).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
    expect(await exists(changed)).toBe(true);
  });

  test("M-11/AK1 when the audit write fails, the booking stays", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();
    const fingerprint = await ask(token, id);
    await withAuditOutage(id, async () => {
      await expect(deleteBooking(token, { bookingId: id, version: 1, confirm: fingerprint })).rejects.toThrow();
    });
    expect(await exists(id)).toBe(true);
    expect(await rows(sql`select 1 from audit_log where entity_id = ${id} and action = 'booking.deleted'`)).toEqual([]);
  });

  test("M-11/AK1 the audit list takes the name from the booking; a deleted booking has none (shown as smazaná rezervace)", async () => {
    const token = await signIn();
    const kept = await newBooking("11:00");
    const deleted = await newBooking("13:00");
    expect((await deleteBooking(token, { bookingId: deleted, version: 1, confirm: await ask(token, deleted) })).ok).toBe(true);
    expect(await bookingsModule.bookingNames(token, [kept, deleted, kept, "not-an-id", "1"])).toEqual({ ok: true, data: { [kept]: "Test Klient" } });
    expect(await bookingsModule.bookingNames(token, [])).toEqual({ ok: true, data: {} });
    expect(await bookingsModule.bookingNames(undefined, [kept])).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
  });

  test("M-11/AK2 no audit entry of a booking holds the client's personal data, also after editing it; the database refuses one that does", async () => {
    const token = await signIn();
    const id = await newBooking("11:00");
    const detail = await bookingDetail(token, id);
    if (!detail.ok) throw new Error(detail.error);
    const fields = { serviceId: SERVICE_ID, location: "studio", date: "2026-11-12", time: "11:00", name: "Nové Jméno", phone: "777 123 456", address: "", note: "Tajná poznámka" };
    expect((await updateBooking(token, { bookingId: id, version: 1, fields }, () => NOW)).ok).toBe(true);
    await confirmBooking(token, id);
    await cancelBooking(token, { bookingId: id, version: 3, cancelledBy: "client" });
    expect((await deleteBooking(token, { bookingId: id, version: 4, confirm: await ask(token, id, 4) })).ok).toBe(true);

    const entries = await rows(sql`select action, before, after from audit_log where entity_id = ${id} order by id`);
    expect(entries.map((entry) => entry.action)).toEqual(["booking.created", "booking.updated", "booking.confirmed", "booking.cancelled", "booking.deleted"]);
    const written = JSON.stringify(entries);
    for (const value of [...PERSONAL.map((key) => `"${key}"`), "Test Klient", detail.data.customerPhone, "Nové Jméno", "777 123 456", "Tajná poznámka"]) {
      expect(written).not.toContain(value);
    }
    expect(entries[1].after).toEqual({ changedPersonal: "customerName,customerPhone,note" });
    // Older entries were cleaned by migration 0014: no entry of the whole log holds personal data.
    const leaking = await rows(sql`select count(*)::int as n from audit_log where action like 'booking.%'
      and (coalesce(before, '{}'::jsonb) ?| array['customerName', 'customerPhone', 'customerAddress', 'note']
        or coalesce(after, '{}'::jsonb) ?| array['customerName', 'customerPhone', 'customerAddress', 'note'])`);
    expect(leaking).toEqual([{ n: 0 }]);
    await expect(pool.query(`insert into audit_log (action, actor, entity_id, after) values ('booking.created', 'client', $1, '{"customerName": "X"}')`, [id])).rejects.toMatchObject({ code: "23514" });
    await expect(pool.query(`insert into audit_log (action, actor, entity_id, before) values ('booking.updated', 'owner', $1, '{"note": "X"}')`, [id])).rejects.toMatchObject({ code: "23514" });
  });

  test("M-11/AK2 the database takes only known keys with text values in an entry of a booking (Codex review of phase 6)", async () => {
    const id = randomUUID();
    const refused = [
      ["booking.updated", "after", { changedPersonal: "Jan Novák, 777123456" }],
      ["booking.updated", "after", { status: { customerName: "Jan Novák" } }],
      ["booking.updated", "after", { who: "Jan Novák" }],
      ["booking.updated", "after", { startsAt: 1 }],
      ["booking.updated", "before", { changedPersonal: "note" }],
      ["booking.created", "after", ["Jan Novák"]],
    ] as const;
    for (const [action, column, value] of refused) {
      await expect(
        pool.query(`insert into audit_log (action, actor, entity_id, ${column}) values ($1, 'owner', $2, $3)`, [action, id, JSON.stringify(value)]),
        JSON.stringify(value),
      ).rejects.toMatchObject({ code: "23514" });
    }
    const allowed = { status: "pending", serviceName: "Masáž", changedPersonal: "customerName,note" };
    await pool.query("insert into audit_log (action, actor, entity_id, after) values ('booking.updated', 'owner', $1, $2)", [id, JSON.stringify(allowed)]);
    // Entries of other things keep their own keys (a service's name is no client's data).
    await pool.query(`insert into audit_log (action, actor, entity_id, after) values ('service.created', 'owner', $1, '{"name": "Masáž"}')`, [id]);
    await pool.query("delete from audit_log where entity_id = $1", [id]);
  });

  test("M-11/AK3 the form of a deleted booking sent again is a new submission with every check, ALTCHA too", async () => {
    const formToken = randomUUID();
    const input = { serviceId: SERVICE_ID, location: "studio", date: "2026-11-12", time: "11:00", name: "Test Klient", phone: randomPhone(), formToken };
    const guard = await bookingGuard();
    const first = await createBooking(input, () => NOW, guard);
    if (!first.ok) throw new Error(first.error);
    const token = await signIn();
    expect((await deleteBooking(token, { bookingId: first.data.id, version: 1, confirm: await ask(token, first.data.id) })).ok).toBe(true);

    // The spent ALTCHA solution is refused; a new one saves a new booking.
    expect((await createBooking(input, () => NOW, guard)).ok).toBe(false);
    const again = await createBooking(input, () => NOW, await bookingGuard());
    if (!again.ok) throw new Error(again.error);
    expect(again.data.id).not.toBe(first.data.id);
    expect(await rows(sql`select status from bookings where form_token = ${formToken}`)).toEqual([{ status: "pending" }]);
  });
});

describe("cancelling days", () => {
  const states = (ids: string[]) =>
    rows(sql`select id, status, cancelled_by from bookings where id in (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )}) order by starts_at`);
  const show = async (token: string, range: unknown) => {
    const asked = await cancelRange(token, { range });
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    return asked.data;
  };

  test("M-12/AK1 the days list the pending and confirmed bookings; after the confirmation all are cancelled by the owner, each with an audit entry", async () => {
    const token = await signIn();
    const pending = await newBooking("09:00");
    const confirmed = await newBooking("11:00");
    const cancelled = await newBooking("13:00");
    await confirmBooking(token, confirmed);
    await cancelBooking(token, { bookingId: cancelled, version: 1, cancelledBy: "client" });
    const phones = await rows(sql`select customer_phone from bookings where id in (${pending}, ${confirmed}) order by starts_at`);

    const asked = await show(token, { from: "2026-11-12" });
    expect(asked.affected).toEqual([
      { id: pending, startsAt: new Date("2026-11-12T08:00:00Z"), endsAt: new Date("2026-11-12T09:00:00Z"), customerName: "Test Klient", customerPhone: phones[0].customer_phone },
      { id: confirmed, startsAt: new Date("2026-11-12T10:00:00Z"), endsAt: new Date("2026-11-12T11:00:00Z"), customerName: "Test Klient", customerPhone: phones[1].customer_phone },
    ]);
    expect(await states([pending, confirmed])).toMatchObject([{ status: "pending" }, { status: "confirmed" }]);

    // "To" left empty is the same day as "to" equal to "from".
    const done = await cancelRange(token, { range: { from: "2026-11-12", to: "2026-11-12" }, confirm: asked.fingerprint });
    expect(done).toEqual({ ok: true, data: { status: "cancelled", cancelled: asked.affected } });
    expect(await states([pending, confirmed, cancelled])).toEqual([
      { id: pending, status: "cancelled", cancelled_by: "owner" },
      { id: confirmed, status: "cancelled", cancelled_by: "owner" },
      { id: cancelled, status: "cancelled", cancelled_by: "client" },
    ]);
    for (const [id, status] of [
      [pending, "pending"],
      [confirmed, "confirmed"],
    ]) {
      expect(await rows(sql`select actor, before, after from audit_log where entity_id = ${id} and action = 'booking.cancelled'`)).toEqual([
        { actor: "owner", before: { status }, after: { status: "cancelled", cancelledBy: "owner" } },
      ]);
    }
    // Nothing left on the day: nothing to ask.
    expect(await cancelRange(token, { range: { from: "2026-11-12" } })).toEqual({ ok: true, data: { status: "cancelled", cancelled: [] } });
  });

  test("M-12/AK1 wrong days and a missing login change nothing", async () => {
    const token = await signIn();
    const id = await newBooking("09:00");
    expect(await cancelRange(token, { range: { from: "2026-11-12", to: "2026-11-11" } })).toEqual({ ok: false, error: "RANGE_ENDS_BEFORE_START" });
    for (const range of [{}, { from: "" }, { from: "12. 11. 2026" }, { from: "2026-11-12", to: "zítra" }, null]) {
      expect(await cancelRange(token, { range }), JSON.stringify(range)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
    const asked = await show(token, { from: "2026-11-12" });
    for (const missing of [undefined, "made-up-token"]) {
      expect(await cancelRange(missing, { range: { from: "2026-11-12" }, confirm: asked.fingerprint })).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
    expect(await states([id])).toMatchObject([{ status: "pending" }]);
  });

  test("M-12/AK2 a list changed since it was shown cancels nothing and shows the new list; a failed audit write cancels none", async () => {
    const token = await signIn();
    const first = await newBooking("09:00");
    const asked = await show(token, { from: "2026-11-12" });
    const second = await newBooking("11:00");

    const again = await cancelRange(token, { range: { from: "2026-11-12" }, confirm: asked.fingerprint });
    if (!again.ok || again.data.status !== "needs_confirmation") throw new Error(JSON.stringify(again));
    expect(again.data.affected.map((booking) => booking.id)).toEqual([first, second]);
    await confirmBooking(token, first);
    const changed = await cancelRange(token, { range: { from: "2026-11-12" }, confirm: again.data.fingerprint });
    expect(changed.ok && changed.data.status).toBe("needs_confirmation");
    expect(await states([first, second])).toMatchObject([{ status: "confirmed" }, { status: "pending" }]);

    const current = await show(token, { from: "2026-11-12" });
    await withAuditOutage(second, async () => {
      await expect(cancelRange(token, { range: { from: "2026-11-12" }, confirm: current.fingerprint })).rejects.toThrow();
    });
    expect(await states([first, second])).toMatchObject([{ status: "confirmed" }, { status: "pending" }]);
    expect(await rows(sql`select 1 from audit_log where entity_id in (${first}, ${second}) and action = 'booking.cancelled'`)).toEqual([]);
  });
});

describe("deleting days", () => {
  const exist = async (ids: string[]) =>
    (await rows(sql`select id from bookings where id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)}) order by starts_at`)).map((row) => row.id);
  const show = async (token: string, range: unknown) => {
    const asked = await deleteRange(token, { range });
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    return asked.data;
  };
  const cancelled = async (time: string, by: "client" | "owner" = "client") => {
    const id = await newBooking(time);
    await cancelBooking(await signIn(), { bookingId: id, version: 1, cancelledBy: by });
    return id;
  };

  test("M-12/AK3 only the cancelled bookings of the day are listed and deleted, each with booking.deleted without personal data; the others are listed apart and stay", async () => {
    const token = await signIn();
    const pending = await newBooking("09:00");
    const confirmed = await newBooking("10:00");
    await confirmBooking(token, confirmed);
    const byClient = await cancelled("13:00", "client");
    const byOwner = await cancelled("15:00", "owner");

    const asked = await show(token, { from: "2026-11-12" });
    expect(asked.affected.map((booking) => booking.id)).toEqual([byClient, byOwner]);
    expect(asked.notCancelled.map((booking) => booking.id)).toEqual([pending, confirmed]);
    expect(await exist([pending, confirmed, byClient, byOwner])).toHaveLength(4);

    const done = await deleteRange(token, { range: { from: "2026-11-12", to: "2026-11-12" }, confirm: asked.fingerprint });
    expect(done).toEqual({ ok: true, data: { status: "deleted", deleted: asked.affected, notCancelled: asked.notCancelled } });
    expect(await exist([pending, confirmed, byClient, byOwner])).toEqual([pending, confirmed]);
    for (const [id, time] of [
      [byClient, "2026-11-12T12:00:00.000Z"],
      [byOwner, "2026-11-12T14:00:00.000Z"],
    ]) {
      const audit = await rows(sql`select actor, before, after from audit_log where entity_id = ${id} and action = 'booking.deleted'`);
      expect(audit).toEqual([{ actor: "owner", before: { status: "cancelled", startsAt: time, location: "studio", serviceName: "Klasická masáž zad" }, after: null }]);
      expect(JSON.stringify(audit)).not.toMatch(/Test Klient|\d{3} \d{3} \d{3}/);
    }

    // The same confirmation again, and days with nothing cancelled: nothing to delete, nothing to ask.
    expect(await deleteRange(token, { range: { from: "2026-11-12" }, confirm: asked.fingerprint })).toEqual({
      ok: true,
      data: { status: "deleted", deleted: [], notCancelled: asked.notCancelled },
    });
    expect(await exist([pending, confirmed])).toEqual([pending, confirmed]);
  });

  test("M-12/AK3 a day is midnight to midnight in Prague, also on the day the clock changes; a booking starting the day before or at the next midnight stays", async () => {
    const token = await signIn();
    // 2030-03-31 is the day the clock moves forward (23 hours); no other test books in 2030.
    await getDb().execute(sql`delete from bookings where starts_at >= '2030-03-29' and starts_at < '2030-04-03'`);
    const insert = async (start: string) =>
      String(
        (
          await rows(sql`insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, status, form_token, cancelled_by)
            select id, name, 60, 700, (${start}::timestamp at time zone 'Europe/Prague'), (${start}::timestamp at time zone 'Europe/Prague') + interval '1 hour',
                   'Test Klient', '777 000 009', 'cancelled', gen_random_uuid(), 'client'
            from services where id = ${SERVICE_ID} returning id`)
        )[0].id,
      );
    try {
      const before = await insert("2030-03-30 23:00");
      // Starts the day before and runs past midnight: it belongs to the day it starts on, so it stays.
      const across = await insert("2030-03-30 23:30");
      const first = await insert("2030-03-31 00:00");
      const last = await insert("2030-03-31 23:00");
      const after = await insert("2030-04-01 00:00");

      const asked = await show(token, { from: "2030-03-31" });
      expect(asked.affected.map((booking) => booking.id)).toEqual([first, last]);
      expect((await deleteRange(token, { range: { from: "2030-03-31" }, confirm: asked.fingerprint })).ok).toBe(true);
      expect(await exist([before, across, first, last, after])).toEqual([before, across, after]);
    } finally {
      await getDb().execute(sql`delete from bookings where starts_at >= '2030-03-29' and starts_at < '2030-04-03'`);
    }
  });

  test("M-12/AK4 wrong days, a missing login, a confirmation for other days or a changed list delete nothing; a failed audit write deletes none", async () => {
    const token = await signIn();
    const first = await cancelled("09:00");
    expect(await deleteRange(token, { range: { from: "2026-11-12", to: "2026-11-11" } })).toEqual({ ok: false, error: "RANGE_ENDS_BEFORE_START" });
    for (const range of [{}, { from: "" }, { from: "12. 11. 2026" }, { from: "2026-11-12", to: "zítra" }, null]) {
      expect(await deleteRange(token, { range }), JSON.stringify(range)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
    const asked = await show(token, { from: "2026-11-12" });
    for (const missing of [undefined, "made-up-token"]) {
      expect(await deleteRange(missing, { range: { from: "2026-11-12" }, confirm: asked.fingerprint })).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
    // The confirmation of one day sent with other days asks again.
    const other = await deleteRange(token, { range: { from: "2026-11-12", to: "2026-11-13" }, confirm: asked.fingerprint });
    expect(other.ok && other.data.status).toBe("needs_confirmation");
    // A booking cancelled after the list was shown changes the list.
    const second = await cancelled("11:00");
    const changed = await deleteRange(token, { range: { from: "2026-11-12" }, confirm: asked.fingerprint });
    if (!changed.ok || changed.data.status !== "needs_confirmation") throw new Error(JSON.stringify(changed));
    expect(changed.data.affected.map((booking) => booking.id)).toEqual([first, second]);
    expect(await exist([first, second])).toEqual([first, second]);

    const fresh = changed.data.fingerprint;
    await withAuditOutage(second, async () => {
      await expect(deleteRange(token, { range: { from: "2026-11-12" }, confirm: fresh })).rejects.toThrow();
    });
    expect(await exist([first, second])).toEqual([first, second]);
    expect(await rows(sql`select 1 from audit_log where entity_id in (${first}, ${second}) and action = 'booking.deleted'`)).toEqual([]);
  });
});

describe("card file: deleting a client", () => {
  // Cards made by these tests are named "Test …"; the test user removes leftovers (test database, R-20).
  const cleanCards = async () => {
    await getDb().execute(sql`update bookings set client_id = null where client_id in (select id from clients where name like 'Test %')`);
    await getDb().execute(sql`delete from client_notes where client_id in (select id from clients where name like 'Test %')`);
    await getDb().execute(sql`delete from clients where name like 'Test %'`);
  };
  beforeEach(cleanCards);
  afterAll(cleanCards);

  const card = async () => String((await rows(sql`insert into clients (name, phone) values ('Test Mazaný', '777 000 041') returning id`))[0].id);
  const cardExists = async (id: string) => (await rows(sql`select 1 from clients where id = ${id}`)).length === 1;
  const noteCount = async (id: string) => Number((await rows(sql`select count(*) as n from client_notes where client_id = ${id}`))[0].n);
  const ask = async (token: string, clientId: string) => {
    const asked = await deleteClient(token, { clientId });
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    return asked.data;
  };

  test("M-6/AK8 a client without bookings is deleted after the question, with its notes, and the audit keeps only the count", async () => {
    const token = await signIn();
    const id = await card();
    await addNote(token, { clientId: id, noteDate: "2026-11-02", text: "Záda, pozor na levé rameno." });
    await addNote(token, { clientId: id, noteDate: "2026-11-09", text: "Šíje lépe." });

    const asked = await ask(token, id);
    expect(asked.noteCount).toBe(2);
    expect(await cardExists(id)).toBe(true);
    expect(await deleteClient(token, { clientId: id, confirm: asked.fingerprint })).toEqual({ ok: true, data: { status: "deleted" } });
    expect(await cardExists(id)).toBe(false);
    expect(await noteCount(id)).toBe(0);
    const audit = await rows(sql`select actor, before, after from audit_log where entity_id = ${id} and action = 'client.deleted'`);
    expect(audit).toEqual([{ actor: "owner", before: { noteCount: "2" }, after: null }]);
    expect(JSON.stringify(await rows(sql`select before, after from audit_log where entity_id = ${id}`))).not.toMatch(/Mazaný|777 000 041|rameno|Šíje/);
    // Sent again: the card is gone.
    expect(await deleteClient(token, { clientId: id, confirm: asked.fingerprint })).toEqual({ ok: false, error: "CLIENT_NOT_FOUND" });
  });

  test("M-6/AK8 a client with any booking, also a cancelled one, is not deleted and keeps its notes", async () => {
    const token = await signIn();
    for (const state of ["pending", "confirmed", "cancelled"] as const) {
      const id = await card();
      await addNote(token, { clientId: id, noteDate: "2026-11-02", text: "Poznámka." });
      const booking = await newBooking("09:00");
      if (state === "confirmed") await confirmBooking(token, booking);
      if (state === "cancelled") await cancelBooking(token, { bookingId: booking, version: 1, cancelledBy: "client" });
      await getDb().execute(sql`update bookings set client_id = ${id} where id = ${booking}`);

      const asked = await ask(token, id);
      expect(await deleteClient(token, { clientId: id, confirm: asked.fingerprint }), state).toEqual({ ok: false, error: "CLIENT_HAS_BOOKINGS" });
      expect(await cardExists(id), state).toBe(true);
      expect(await noteCount(id), state).toBe(1);
      expect(await rows(sql`select 1 from audit_log where entity_id = ${id} and action = 'client.deleted'`), state).toEqual([]);
      await getDb().execute(sql`delete from bookings where id = ${booking}`);
    }
  });

  test("M-6/AK8 after a change of the card or of a note the confirmation deletes nothing and asks again; a missing login and a failed audit write delete nothing", async () => {
    const token = await signIn();
    const id = await card();
    const first = await ask(token, id);
    await addNote(token, { clientId: id, noteDate: "2026-11-02", text: "Nová poznámka." });
    const afterNote = await deleteClient(token, { clientId: id, confirm: first.fingerprint });
    expect(afterNote.ok && afterNote.data).toMatchObject({ status: "needs_confirmation", noteCount: 1 });

    const second = await ask(token, id);
    const [note] = await rows(sql`select id, version from client_notes where client_id = ${id}`);
    await updateNote(token, { noteId: String(note.id), version: Number(note.version), noteDate: "2026-11-02", text: "Upravená poznámka." });
    const afterEdit = await deleteClient(token, { clientId: id, confirm: second.fingerprint });
    expect(afterEdit.ok && afterEdit.data.status).toBe("needs_confirmation");

    const third = await ask(token, id);
    await updateClient(token, { clientId: id, version: 1, name: "Test Mazaný Jinak", phone: "777 000 041", address: "" });
    const afterCard = await deleteClient(token, { clientId: id, confirm: third.fingerprint });
    expect(afterCard.ok && afterCard.data.status).toBe("needs_confirmation");

    const current = await ask(token, id);
    for (const missing of [undefined, "made-up-token"]) {
      expect(await deleteClient(missing, { clientId: id, confirm: current.fingerprint })).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
    for (const wrong of ["", "not-an-id", randomUUID()]) {
      expect(await deleteClient(token, { clientId: wrong, confirm: current.fingerprint }), wrong).toEqual({ ok: false, error: "CLIENT_NOT_FOUND" });
    }
    await withAuditOutage(id, async () => {
      await expect(deleteClient(token, { clientId: id, confirm: current.fingerprint })).rejects.toThrow();
    });
    expect(await cardExists(id)).toBe(true);
    expect(await noteCount(id)).toBe(1);
  });

  // Both orders forced (Codex review of phase 9): a second connection holds the card the way the other operation
  // would, so the one under test has to wait for it, and the order is never left to chance.
  const holdWhile = async <T,>(hold: (other: pg.Client) => Promise<void>, operation: () => Promise<T>) => {
    const other = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await other.connect();
    try {
      await other.query("begin");
      await hold(other);
      let settled = false;
      const running = operation().finally(() => {
        settled = true;
      });
      await new Promise((resolve) => setTimeout(resolve, 300));
      const waited = !settled;
      await other.query("commit");
      return { waited, result: await running };
    } finally {
      await other.end();
    }
  };
  const deleteRaw = async (other: pg.Client, id: string) => {
    await other.query("select 1 from clients where id = $1 for update", [id]);
    await other.query("delete from client_notes where client_id = $1", [id]);
    await other.query("delete from clients where id = $1", [id]);
  };

  test("M-6/AK8 a deletion of the client in progress: confirming, the owner's own booking, assigning, a new note and editing the card wait for it and then get a plain refusal", async () => {
    const token = await signIn();
    const pending = await newBooking("09:00");
    const confirmed = await newBooking("13:00");
    await confirmBooking(token, confirmed, undefined, "new");
    const operations: [string, (id: string) => Promise<unknown>][] = [
      ["confirm", (id) => confirmBooking(token, pending, undefined, id)],
      [
        "own booking",
        (id) =>
          createManualBooking(
            token,
            { fields: { serviceId: SERVICE_ID, location: "studio", date: "2026-11-12", time: "16:00", name: "Test Ruční", phone: randomPhone(), note: "", formToken: randomUUID() }, client: id },
            () => NOW,
          ),
      ],
      ["assign", async (id) => bookingsModule.assignClient(token, { bookingId: confirmed, version: Number((await rows(sql`select version from bookings where id = ${confirmed}`))[0].version), client: id })],
      ["new note", (id) => addNote(token, { clientId: id, noteDate: "2026-11-02", text: "Souběh." })],
      ["card edit", (id) => updateClient(token, { clientId: id, version: 1, name: "Test Jinak", phone: "777 000 041", address: "" })],
    ];
    for (const [name, operation] of operations) {
      const id = await card();
      const { waited, result } = await holdWhile((other) => deleteRaw(other, id), () => operation(id));
      expect(waited, name).toBe(true);
      expect(result, name).toEqual({ ok: false, error: "CLIENT_NOT_FOUND" });
    }
    expect(await rows(sql`select status, client_id from bookings where id = ${pending}`)).toEqual([{ status: "pending", client_id: null }]);
    expect(await rows(sql`select 1 from bookings where customer_name = 'Test Ruční'`)).toEqual([]);
  });

  test("M-6/AK8 a booking or a note given to the client while it is being deleted: the deletion waits and then refuses or asks again", async () => {
    const token = await signIn();
    const booked = await card();
    const asked = await ask(token, booked);
    const { waited, result } = await holdWhile(
      async (other) => {
        // As confirming does: the card held, then a booking pointing to it.
        await other.query("select 1 from clients where id = $1 for key share", [booked]);
        await other.query(
          `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, status, form_token, client_id)
           select id, name, 60, 700, '2026-11-12 10:00 Europe/Prague', '2026-11-12 11:00 Europe/Prague', 'Test Klient', '777 000 042', 'confirmed', gen_random_uuid(), $1
           from services where id = $2`,
          [booked, SERVICE_ID],
        );
      },
      () => deleteClient(token, { clientId: booked, confirm: asked.fingerprint }),
    );
    expect(waited).toBe(true);
    expect(result).toEqual({ ok: false, error: "CLIENT_HAS_BOOKINGS" });
    expect(await cardExists(booked)).toBe(true);

    const noted = await card();
    const askedNoted = await ask(token, noted);
    const second = await holdWhile(
      (other) => other.query("insert into client_notes (client_id, note_date, text) values ($1, '2026-11-02', 'Souběh.')", [noted]).then(() => undefined),
      () => deleteClient(token, { clientId: noted, confirm: askedNoted.fingerprint }),
    );
    expect(second.waited).toBe(true);
    expect(second.result).toMatchObject({ ok: true, data: { status: "needs_confirmation", noteCount: 1 } });
    expect(await cardExists(noted)).toBe(true);
  });
});

describe("card file: confirming with a client", () => {
  // Cards made by these tests: the app never deletes clients (M-6/AK3), the test user does (test database, R-20).
  const cleanCards = async () => {
    await getDb().execute(sql`update bookings set client_id = null where client_id in (select id from clients where name like 'Test %')`);
    await getDb().execute(sql`delete from client_notes where client_id in (select id from clients where name like 'Test %')`);
    await getDb().execute(sql`delete from clients where name like 'Test %'`);
  };
  beforeEach(cleanCards);
  afterAll(cleanCards);

  const card = async (name: string, phone: string) =>
    String((await rows(sql`insert into clients (name, phone) values (${name}, ${phone}) returning id`))[0].id);
  const bookingRow = async (id: string) => (await rows(sql`select status, client_id, version from bookings where id = ${id}`))[0];
  const cardCount = async () => Number((await rows(sql`select count(*) as n from clients`))[0].n);
  const stored = (phone: string) => `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`;

  test("M-6/AK1 confirming with a new client makes one card from the booking's contacts and links it, with its audit", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();
    expect(await confirmBooking(token, id, undefined, "new")).toEqual({ ok: true, data: null });

    const booking = await bookingRow(id);
    expect(booking).toMatchObject({ status: "confirmed", version: 2 });
    const [created] = await rows(sql`select c.name, c.phone, c.address from clients c join bookings b on b.client_id = c.id where b.id = ${id}`);
    const [contacts] = await rows(sql`select customer_name as name, customer_phone as phone, customer_address as address from bookings where id = ${id}`);
    expect(created).toEqual(contacts);

    const entries = await rows(sql`select action, before, after from audit_log where entity_id = ${id} order by id`);
    expect(entries).toEqual([
      { action: "booking.created", before: null, after: expect.anything() },
      { action: "booking.confirmed", before: { status: "pending" }, after: { status: "confirmed", clientId: booking.client_id } },
    ]);
    const cardEntries = await rows(sql`select action, actor, before, after from audit_log where entity_id = ${String(booking.client_id)}`);
    expect(cardEntries).toEqual([{ action: "client.created", actor: "owner", before: null, after: null }]);
  });

  test("M-6/AK1 confirming with an existing client links it; an unknown or malformed choice confirms nothing and makes no card", async () => {
    const token = await signIn();
    const existing = await card("Test Stálá Klientka", "777 100 200");
    const id = await newBooking("11:00");
    const before = await cardCount();
    for (const choice of [randomUUID(), "not-a-uuid", "", "NEW"]) {
      expect(await confirmBooking(token, id, undefined, choice), choice).toEqual({ ok: false, error: "CLIENT_NOT_FOUND" });
    }
    expect(await bookingRow(id)).toMatchObject({ status: "pending", client_id: null, version: 1 });
    expect(await cardCount()).toBe(before);

    expect(await confirmBooking(token, id, 1, existing)).toEqual({ ok: true, data: null });
    expect(await bookingRow(id)).toMatchObject({ status: "confirmed", client_id: existing, version: 2 });
    expect(await cardCount()).toBe(before);
  });

  test("M-6/AK1 a repeated or parallel confirmation, also with another choice, makes no second card and keeps the client", async () => {
    const token = await signIn();
    const existing = await card("Test Souběh", "777 100 300");
    for (let round = 0; round < 3; round += 1) {
      const id = await newBooking(`1${round + 1}:00`);
      const before = await cardCount();
      const results = await Promise.all([confirmBooking(token, id, undefined, "new"), confirmBooking(token, id, undefined, existing)]);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: "NOT_PENDING" }]);
      const booking = await bookingRow(id);
      expect(await cardCount()).toBe(results[0].ok ? before + 1 : before);
      if (results[1].ok) expect(booking.client_id).toBe(existing);
      expect(await rows(sql`select after from audit_log where entity_id = ${id} and action = 'booking.confirmed'`)).toEqual([{ after: { status: "confirmed", clientId: booking.client_id } }]);

      expect(await confirmBooking(token, id, undefined, "new")).toEqual({ ok: false, error: "NOT_PENDING" });
      expect((await bookingRow(id)).client_id).toBe(booking.client_id);
      expect(await cardCount()).toBe(results[0].ok ? before + 1 : before);
    }
  });

  test("M-6/AK1 M-6/AK2 the choice suggests cards with the same phone or name (case and accents aside), lists the others in Czech order, and assigns nothing", async () => {
    const token = await signIn();
    const phone = randomPhone();
    const sameName = await card("Test Žofie Nováková", "777 100 400");
    const samePhone = await card("Test Jiná Osoba", stored(phone));
    // Czech order: Č after C, Ch after H.
    const ordered = [await card("Test Čapek", "777 100 500"), await card("Test Horák", "777 100 700"), await card("Test Chalupa", "777 100 600")];

    const found = await clientChoices(token, [
      { name: "TEST ŽOFIE NOVAKOVA", phone: "777 999 999" },
      { name: "Test Nikdo", phone: stored(phone) },
      { name: "Test Nováková", phone: "777 999 998" },
    ]);
    if (!found.ok) throw new Error(found.error);
    expect(found.data.suggested).toEqual([[sameName], [samePhone], []]);
    const positions = ordered.map((id) => found.data.clients.findIndex((client) => client.id === id));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(found.data.clients.find((client) => client.id === samePhone)).toEqual({ id: samePhone, name: "Test Jiná Osoba", phone: stored(phone) });

    // The same phone assigns nothing by itself: confirmed without a choice, the booking has no client (M-6/AK2).
    const result = await createBooking(
      { serviceId: SERVICE_ID, location: "studio", date: "2026-11-12", time: "11:00", name: "Test Jiná Osoba", phone, formToken: randomUUID() },
      () => NOW,
      await bookingGuard(),
    );
    if (!result.ok) throw new Error(result.error);
    expect((await bookingRow(result.data.id)).client_id).toBeNull();
    expect(await confirmBooking(token, result.data.id)).toEqual({ ok: true, data: null });
    expect((await bookingRow(result.data.id)).client_id).toBeNull();
  });

  test("M-6/AK1 when an audit write fails, neither the card nor the confirmation is saved", async () => {
    const id = await newBooking("11:00");
    const token = await signIn();
    const before = await cardCount();
    await withAuditOutage(id, async () => {
      await expect(confirmBooking(token, id, undefined, "new")).rejects.toThrow();
    });
    expect(await bookingRow(id)).toMatchObject({ status: "pending", client_id: null, version: 1 });
    expect(await cardCount()).toBe(before);
  });

  test("M-6/AK7 the choice of clients and confirming with a client need the owner's login", async () => {
    const id = await newBooking("11:00");
    const before = await cardCount();
    expect(await clientChoices(undefined, [{ name: "Test Klient", phone: "777 123 456" }])).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    expect(await clientChoices("forged", [])).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    expect(await confirmBooking(undefined, id, undefined, "new")).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    expect(await bookingRow(id)).toMatchObject({ status: "pending", client_id: null });
    expect(await cardCount()).toBe(before);
  });
});

describe("card file: the owner's own booking and changing the client", () => {
  const cleanCards = async () => {
    await getDb().execute(sql`update bookings set client_id = null where client_id in (select id from clients where name like 'Test %')`);
    await getDb().execute(sql`delete from client_notes where client_id in (select id from clients where name like 'Test %')`);
    await getDb().execute(sql`delete from clients where name like 'Test %'`);
  };
  beforeEach(cleanCards);
  afterAll(cleanCards);

  const card = async (name: string, phone: string) =>
    String((await rows(sql`insert into clients (name, phone) values (${name}, ${phone}) returning id`))[0].id);
  const cardCount = async () => Number((await rows(sql`select count(*) as n from clients`))[0].n);
  const bookingRow = async (id: string) => (await rows(sql`select status, client_id, version from bookings where id = ${id}`))[0];
  const fields = (phone: string) => ({ serviceId: SERVICE_ID, location: "studio", date: "2026-11-12", time: "11:00", name: "Test Ruční Karta", phone, note: "", formToken: randomUUID() });
  const write = (token: string, input: { fields: ReturnType<typeof fields>; client?: string; clientChecked?: string }) => createManualBooking(token, input, () => NOW);
  const onTheDay = async () => Number((await rows(sql`select count(*) as n from bookings where starts_at >= '2026-11-12' and starts_at < '2026-11-13'`))[0].n);

  test("M-6/AK6 the owner's own booking with a new client makes a card from its contacts, linked and named in the audit", async () => {
    const token = await signIn();
    const result = await write(token, { fields: fields(randomPhone()), client: "new" });
    if (!result.ok || result.data.status !== "saved") throw new Error(JSON.stringify(result));
    const id = result.data.bookingId;
    const booking = await bookingRow(id);
    expect(booking).toMatchObject({ status: "confirmed" });
    const [linked] = await rows(sql`select c.name, c.phone from clients c join bookings b on b.client_id = c.id where b.id = ${id}`);
    expect(linked).toEqual((await rows(sql`select customer_name as name, customer_phone as phone from bookings where id = ${id}`))[0]);
    const [entry] = await rows(sql`select after from audit_log where entity_id = ${id} and action = 'booking.created'`);
    expect(entry.after).toMatchObject({ status: "confirmed", source: "owner", clientId: booking.client_id });
  });

  test("M-6/AK6 with a card of the same phone a new client saves nothing until the owner has seen the suggestions", async () => {
    const token = await signIn();
    const phone = randomPhone();
    const stored = `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`;
    const existing = await card("Test Někdo Jiný", stored);
    const sent = fields(phone);
    const before = await cardCount();

    const asked = await write(token, { fields: sent, client: "new" });
    expect(asked).toEqual({ ok: true, data: { status: "needs_client", suggested: [existing], checked: existing } });
    expect(await onTheDay()).toBe(0);
    expect(await write(token, { fields: sent, client: "new", clientChecked: "something else" })).toEqual(asked);
    expect(await onTheDay()).toBe(0);
    expect(await cardCount()).toBe(before);

    // The owner chose the suggested card.
    const chosen = await write(token, { fields: sent, client: existing });
    if (!chosen.ok || chosen.data.status !== "saved") throw new Error(JSON.stringify(chosen));
    expect((await bookingRow(chosen.data.bookingId)).client_id).toBe(existing);
    expect(await cardCount()).toBe(before);

    // Another booking of the same phone: after seeing the suggestion the owner still wants a new card.
    const again = { ...fields(phone), time: "13:00" };
    expect((await write(token, { fields: again, client: "new" })).ok).toBe(true);
    const made = await write(token, { fields: again, client: "new", clientChecked: existing });
    if (!made.ok || made.data.status !== "saved") throw new Error(JSON.stringify(made));
    expect((await bookingRow(made.data.bookingId)).client_id).not.toBe(existing);
    expect(await cardCount()).toBe(before + 1);
  });

  test("M-6/AK6 an unknown client saves no booking and no card; without a choice nothing is assigned", async () => {
    const token = await signIn();
    const before = await cardCount();
    for (const client of [randomUUID(), "", "x"]) {
      expect(await write(token, { fields: fields(randomPhone()), client }), client).toEqual({ ok: false, error: "CLIENT_NOT_FOUND" });
    }
    expect(await onTheDay()).toBe(0);
    expect(await cardCount()).toBe(before);
    const plain = await write(token, { fields: fields(randomPhone()) });
    if (!plain.ok || plain.data.status !== "saved") throw new Error(JSON.stringify(plain));
    expect((await bookingRow(plain.data.bookingId)).client_id).toBeNull();
  });

  test("M-6/AK6 the client of a confirmed booking is assigned and changed with its audit; the same client again changes nothing", async () => {
    const token = await signIn();
    const id = await newBooking("11:00");
    expect(await confirmBooking(token, id)).toEqual({ ok: true, data: null });
    const first = await card("Test První", "777 100 800");
    const second = await card("Test Druhá", "777 100 900");

    expect(await assignClient(token, { bookingId: id, version: 2, client: first })).toEqual({ ok: true, data: null });
    expect(await bookingRow(id)).toMatchObject({ client_id: first, version: 3 });
    expect(await assignClient(token, { bookingId: id, version: 3, client: first })).toEqual({ ok: true, data: null });
    expect(await bookingRow(id)).toMatchObject({ client_id: first, version: 3 });
    expect(await assignClient(token, { bookingId: id, version: "3", client: second })).toEqual({ ok: true, data: null });
    expect(await bookingRow(id)).toMatchObject({ client_id: second, version: 4 });

    const entries = await rows(sql`select actor, before, after from audit_log where entity_id = ${id} and action = 'booking.client_assigned' order by id`);
    expect(entries).toEqual([
      { actor: "owner", before: null, after: { clientId: first } },
      { actor: "owner", before: { clientId: first }, after: { clientId: second } },
    ]);

    const before = await cardCount();
    expect(await assignClient(token, { bookingId: id, version: 4, client: "new" })).toEqual({ ok: true, data: null });
    expect(await cardCount()).toBe(before + 1);
    expect((await bookingRow(id)).client_id).not.toBe(second);
  });

  test("M-6/AK6 changing the client is refused for a pending or cancelled booking, from an old form, for an unknown client, and twice at once only one wins", async () => {
    const token = await signIn();
    const existing = await card("Test Stálá", "777 101 000");
    const pending = await newBooking("11:00");
    expect(await assignClient(token, { bookingId: pending, version: 1, client: existing })).toEqual({ ok: false, error: "NOT_CONFIRMED" });
    const cancelled = await newBooking("13:00");
    await cancelBooking(token, { bookingId: cancelled, version: 1, cancelledBy: "owner" });
    expect(await assignClient(token, { bookingId: cancelled, version: 2, client: existing })).toEqual({ ok: false, error: "NOT_CONFIRMED" });
    expect(await assignClient(token, { bookingId: randomUUID(), version: 1, client: existing })).toEqual({ ok: false, error: "BOOKING_NOT_FOUND" });

    await confirmBooking(token, pending);
    expect(await assignClient(token, { bookingId: pending, version: 1, client: existing })).toEqual({ ok: false, error: "STALE" });
    expect(await assignClient(token, { bookingId: pending, version: 2, client: randomUUID() })).toEqual({ ok: false, error: "CLIENT_NOT_FOUND" });
    expect(await assignClient(token, { bookingId: pending, version: 2, client: "" })).toEqual({ ok: false, error: "CLIENT_NOT_FOUND" });
    expect(await bookingRow(pending)).toMatchObject({ client_id: null, version: 2 });

    const results = await Promise.all([
      assignClient(token, { bookingId: pending, version: 2, client: existing }),
      assignClient(token, { bookingId: pending, version: 2, client: "new" }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: "STALE" }]);
    expect(await rows(sql`select 1 from audit_log where entity_id = ${pending} and action = 'booking.client_assigned'`)).toHaveLength(1);
    expect((await bookingRow(pending)).version).toBe(3);
  });
});

describe("card file: list, card and notes", () => {
  const cleanCards = async () => {
    await getDb().execute(sql`update bookings set client_id = null where client_id in (select id from clients where name like 'Test %')`);
    await getDb().execute(sql`delete from client_notes where client_id in (select id from clients where name like 'Test %')`);
    await getDb().execute(sql`delete from clients where name like 'Test %'`);
  };
  beforeEach(cleanCards);
  afterAll(cleanCards);

  const card = async (name: string, phone: string, address: string | null = null) =>
    String((await rows(sql`insert into clients (name, phone, address) values (${name}, ${phone}, ${address}) returning id`))[0].id);
  const cardRow = async (id: string) => (await rows(sql`select name, phone, address, version from clients where id = ${id}`))[0];
  const cardAudit = async (id: string) => rows(sql`select action, actor, before, after from audit_log where entity_id = ${id} order by id`);
  const contacts = (clientId: string, version: unknown, name: unknown, phone: unknown, address: unknown) => ({ clientId, version, name, phone, address });
  const notesOf = async (id: string) =>
    rows(sql`select id, note_date::text as date, text, version from client_notes where client_id = ${id} order by note_date desc, created_at desc, id desc`);

  test("M-6/AK3 the list holds every client in Czech alphabetical order with the phone", async () => {
    const ordered = [await card("Test Čapek", "777 200 100"), await card("Test Horák", "777 200 200"), await card("Test Chalupa", "777 200 300")];
    const token = await signIn();
    const list = await clientList(token);
    if (!list.ok) throw new Error(list.error);
    const positions = ordered.map((id) => list.data.findIndex((client) => client.id === id));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(list.data[positions[0]]).toEqual({ id: ordered[0], name: "Test Čapek", phone: "777 200 100" });
    expect(list.data).toHaveLength(Number((await rows(sql`select count(*) as n from clients`))[0].n));
  });

  test("M-6/AK4 M-6/AK2 the contacts are edited with the booking's checks, the phone stored as 777 123 456, the address cleared; the bookings keep theirs", async () => {
    const token = await signIn();
    const id = await newBooking("11:00");
    expect(await confirmBooking(token, id, undefined, "new")).toEqual({ ok: true, data: null });
    const clientId = String((await rows(sql`select client_id from bookings where id = ${id}`))[0].client_id);
    const [booked] = await rows(sql`select customer_name, customer_phone, customer_address from bookings where id = ${id}`);

    expect(await updateClient(token, contacts(clientId, 1, "  Test Upravená  ", "+420 777 200 400", " Brno, Lidická 1 "))).toEqual({ ok: true, data: null });
    expect(await cardRow(clientId)).toEqual({ name: "Test Upravená", phone: "777 200 400", address: "Brno, Lidická 1", version: 2 });
    expect(await updateClient(token, contacts(clientId, "2", "Test Upravená", "777200400", "   "))).toEqual({ ok: true, data: null });
    expect(await cardRow(clientId)).toEqual({ name: "Test Upravená", phone: "777 200 400", address: null, version: 3 });
    // The same contacts again: nothing saved, no audit entry.
    expect(await updateClient(token, contacts(clientId, 3, "Test Upravená", "777 200 400", ""))).toEqual({ ok: true, data: null });
    expect((await cardRow(clientId)).version).toBe(3);

    expect((await rows(sql`select customer_name, customer_phone, customer_address from bookings where id = ${id}`))[0]).toEqual(booked);
    expect(await cardAudit(clientId)).toEqual([
      { action: "client.created", actor: "owner", before: null, after: null },
      { action: "client.updated", actor: "owner", before: null, after: { changed: "name,phone,address" } },
      { action: "client.updated", actor: "owner", before: null, after: { changed: "address" } },
    ]);
  });

  test("M-6/AK4 wrong contacts, an old form or an unknown card change nothing; of two edits at once exactly one is saved", async () => {
    const token = await signIn();
    const clientId = await card("Test Kontrola", "777 200 500", "Brno 12");
    const refused: [Parameters<typeof updateClient>[1], string][] = [
      [contacts(clientId, 1, "", "777 200 500", ""), "INVALID_INPUT"],
      [contacts(clientId, 1, "   ", "777 200 500", ""), "INVALID_INPUT"],
      [contacts(clientId, 1, "J".repeat(101), "777 200 500", ""), "INVALID_INPUT"],
      [contacts(clientId, 1, "Test Kontrola", "77720050", ""), "INVALID_PHONE"],
      [contacts(clientId, 1, "Test Kontrola", "077 200 500", ""), "INVALID_PHONE"],
      [contacts(clientId, 1, "Test Kontrola", "+421 777 200 500", ""), "INVALID_PHONE"],
      [contacts(clientId, 1, "Test Kontrola", "777 200 500", "Brno"), "INVALID_CLIENT_ADDRESS"],
      [contacts(clientId, 1, "Test Kontrola", "777 200 500", "B".repeat(201)), "INVALID_CLIENT_ADDRESS"],
      [contacts(clientId, 0, "Test Jiná", "777 200 500", ""), "CLIENT_STALE"],
      [contacts(clientId, "x", "Test Jiná", "777 200 500", ""), "CLIENT_STALE"],
      [contacts(clientId, 2, "Test Jiná", "777 200 500", ""), "CLIENT_STALE"],
      [contacts(randomUUID(), 1, "Test Jiná", "777 200 500", ""), "CLIENT_NOT_FOUND"],
      [contacts("not-a-uuid", 1, "Test Jiná", "777 200 500", ""), "CLIENT_NOT_FOUND"],
    ];
    for (const [input, error] of refused) {
      expect(await updateClient(token, input), JSON.stringify(input)).toEqual({ ok: false, error });
    }
    expect(await cardRow(clientId)).toEqual({ name: "Test Kontrola", phone: "777 200 500", address: "Brno 12", version: 1 });
    expect(await cardAudit(clientId)).toEqual([]);

    // Limits that pass: 100 characters of name, 5 and 200 of address.
    expect(await updateClient(token, contacts(clientId, 1, `Test ${"T".repeat(95)}`, "777 200 500", "Brno1"))).toEqual({ ok: true, data: null });
    expect(await updateClient(token, contacts(clientId, 2, "Test Kontrola", "777 200 500", "B".repeat(200)))).toEqual({ ok: true, data: null });

    const results = await Promise.all([
      updateClient(token, contacts(clientId, 3, "Test První", "777 200 500", "")),
      updateClient(token, contacts(clientId, 3, "Test Druhá", "777 200 500", "")),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: "CLIENT_STALE" }]);
    expect((await cardRow(clientId)).version).toBe(4);
    expect(await cardAudit(clientId)).toHaveLength(3);
  });

  test("M-6/AK4 the history holds every booking assigned to the client, all states, newest first", async () => {
    const token = await signIn();
    const clientId = await card("Test Historie", "777 200 600");
    const earlier = await newBooking("11:00");
    const later = await newBooking("13:00");
    const other = await newBooking("15:00");
    for (const id of [earlier, later, other]) expect(await confirmBooking(token, id)).toEqual({ ok: true, data: null });
    for (const id of [earlier, later]) expect(await assignClient(token, { bookingId: id, version: 2, client: clientId })).toEqual({ ok: true, data: null });
    expect(await cancelBooking(token, { bookingId: later, version: 3, cancelledBy: "owner" })).toMatchObject({ ok: true });

    const history = await clientBookings(token, clientId);
    if (!history.ok) throw new Error(history.error);
    expect(history.data.map((booking) => [booking.id, booking.status])).toEqual([
      [later, "cancelled"],
      [earlier, "confirmed"],
    ]);
    expect(await clientBookings(token, randomUUID())).toEqual({ ok: true, data: [] });
    expect(await clientBookings(token, "not-a-uuid")).toEqual({ ok: true, data: [] });
  });

  test("M-6/AK5 notes are added, edited and deleted, newest massage first, and no audit entry holds their text or the contacts", async () => {
    const token = await signIn();
    const clientId = await card("Test Poznámková", "777 200 700", "Brno, Lidická 7");
    const older = "Bolí ji záda, pozor na levé rameno.";
    const newer = "Alergie na levandulový olej.";
    expect(await addNote(token, { clientId, noteDate: "2026-11-02", text: older })).toEqual({ ok: true, data: null });
    expect(await addNote(token, { clientId, noteDate: "2026-11-09", text: `  ${newer}  ` })).toEqual({ ok: true, data: null });
    const shown = await clientCard(token, clientId);
    if (!shown.ok) throw new Error(shown.error);
    expect(shown.data).toMatchObject({ id: clientId, name: "Test Poznámková", phone: "777 200 700", address: "Brno, Lidická 7", version: 1 });
    expect(shown.data.notes.map((note) => [note.noteDate, note.text, note.version])).toEqual([
      ["2026-11-09", newer, 1],
      ["2026-11-02", older, 1],
    ]);
    const [newest, oldest] = shown.data.notes;

    // A new date moves the note to the top; the same date and text again changes nothing.
    expect(await updateNote(token, { noteId: oldest.id, version: 1, noteDate: "2026-11-10", text: older })).toEqual({ ok: true, data: null });
    expect(await updateNote(token, { noteId: oldest.id, version: 2, noteDate: "2026-11-10", text: older })).toEqual({ ok: true, data: null });
    expect(await updateNote(token, { noteId: newest.id, version: "1", noteDate: "2026-11-09", text: "Bez alergií." })).toEqual({ ok: true, data: null });
    expect((await notesOf(clientId)).map((note) => [note.id, note.date, note.text, note.version])).toEqual([
      [oldest.id, "2026-11-10", older, 2],
      [newest.id, "2026-11-09", "Bez alergií.", 2],
    ]);
    expect(await deleteNote(token, { noteId: newest.id, version: 2 })).toEqual({ ok: true, data: null });
    expect((await notesOf(clientId)).map((note) => note.id)).toEqual([oldest.id]);

    expect(await cardAudit(clientId)).toEqual([
      { action: "note.created", actor: "owner", before: null, after: { noteId: oldest.id, noteDate: "2026-11-02" } },
      { action: "note.created", actor: "owner", before: null, after: { noteId: newest.id, noteDate: "2026-11-09" } },
      { action: "note.updated", actor: "owner", before: { noteId: oldest.id, noteDate: "2026-11-02" }, after: { noteId: oldest.id, noteDate: "2026-11-10" } },
      {
        action: "note.updated",
        actor: "owner",
        before: { noteId: newest.id, noteDate: "2026-11-09" },
        after: { noteId: newest.id, noteDate: "2026-11-09", changed: "text" },
      },
      { action: "note.deleted", actor: "owner", before: { noteId: newest.id, noteDate: "2026-11-09" }, after: null },
    ]);
    // As stored in the database: nothing of the notes or the contacts is in any entry of the client (L-1).
    const stored = await rows(sql`select coalesce(before::text, '') || coalesce(after::text, '') as entry from audit_log where entity_id = ${clientId}`);
    for (const secret of ["záda", "Alergie", "alergií", "Poznámková", "777 200 700", "Lidická"]) {
      expect(stored.filter((row) => String(row.entry).includes(secret)), secret).toEqual([]);
    }
  });

  test("M-6/AK5 a wrong note, an old form or an unknown note or card changes nothing; edited and deleted at once, one wins", async () => {
    const token = await signIn();
    const clientId = await card("Test Chybná Poznámka", "777 200 800");
    for (const input of [
      { clientId, noteDate: "2026-11-10", text: "" },
      { clientId, noteDate: "2026-11-10", text: "   " },
      { clientId, noteDate: "2026-11-10", text: "x".repeat(2001) },
      { clientId, noteDate: "2026-02-30", text: "Záda." },
      { clientId, noteDate: "10. 11. 2026", text: "Záda." },
      { clientId, noteDate: "", text: "Záda." },
    ]) {
      expect(await addNote(token, input), JSON.stringify(input).slice(0, 80)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
    expect(await addNote(token, { clientId: randomUUID(), noteDate: "2026-11-10", text: "Záda." })).toEqual({ ok: false, error: "CLIENT_NOT_FOUND" });
    expect(await addNote(token, { clientId: "x", noteDate: "2026-11-10", text: "Záda." })).toEqual({ ok: false, error: "CLIENT_NOT_FOUND" });
    expect(await notesOf(clientId)).toEqual([]);

    expect(await addNote(token, { clientId, noteDate: "2026-11-10", text: "x".repeat(2000) })).toEqual({ ok: true, data: null });
    const [note] = await notesOf(clientId);
    const noteId = String(note.id);
    expect(await updateNote(token, { noteId, version: 1, noteDate: "2026-11-10", text: "" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await updateNote(token, { noteId, version: 2, noteDate: "2026-11-10", text: "Jiná." })).toEqual({ ok: false, error: "NOTE_STALE" });
    expect(await updateNote(token, { noteId: randomUUID(), version: 1, noteDate: "2026-11-10", text: "Jiná." })).toEqual({ ok: false, error: "NOTE_NOT_FOUND" });
    expect(await deleteNote(token, { noteId, version: 2 })).toEqual({ ok: false, error: "NOTE_STALE" });
    expect(await deleteNote(token, { noteId: randomUUID(), version: 1 })).toEqual({ ok: false, error: "NOTE_NOT_FOUND" });
    expect(await notesOf(clientId)).toEqual([{ id: noteId, date: "2026-11-10", text: "x".repeat(2000), version: 1 }]);

    const results = await Promise.all([updateNote(token, { noteId, version: 1, noteDate: "2026-11-10", text: "Jiná." }), deleteNote(token, { noteId, version: 1 })]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: expect.stringMatching(/^NOTE_(STALE|NOT_FOUND)$/) }]);
    expect(await cardAudit(clientId)).toHaveLength(2);
  });

  test("M-6/AK7 without the owner's login the card file returns nothing and changes nothing", async () => {
    const clientId = await card("Test Cizí", "777 200 900");
    const token = await signIn();
    expect(await addNote(token, { clientId, noteDate: "2026-11-10", text: "Záda." })).toEqual({ ok: true, data: null });
    const [note] = await notesOf(clientId);
    await logout(token);

    for (const session of [undefined, "forged", token]) {
      expect(await clientList(session)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await clientCard(session, clientId)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await clientBookings(session, clientId)).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await updateClient(session, contacts(clientId, 1, "Test Změněná", "777 200 901", ""))).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await addNote(session, { clientId, noteDate: "2026-11-10", text: "Cizí." })).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await updateNote(session, { noteId: String(note.id), version: 1, noteDate: "2026-11-10", text: "Cizí." })).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
      expect(await deleteNote(session, { noteId: String(note.id), version: 1 })).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
    expect(await cardRow(clientId)).toEqual({ name: "Test Cizí", phone: "777 200 900", address: null, version: 1 });
    expect(await notesOf(clientId)).toEqual([{ id: note.id, date: "2026-11-10", text: "Záda.", version: 1 }]);
    expect(await cardAudit(clientId)).toHaveLength(1);
  });
});

describe("card file: the audit by client", () => {
  const cleanCards = async () => {
    await getDb().execute(sql`update bookings set client_id = null where client_id in (select id from clients where name like 'Test %')`);
    await getDb().execute(sql`delete from client_notes where client_id in (select id from clients where name like 'Test %')`);
    await getDb().execute(sql`delete from clients where name like 'Test %'`);
  };
  beforeEach(cleanCards);
  afterAll(cleanCards);

  const card = async (name: string, phone: string) =>
    String((await rows(sql`insert into clients (name, phone) values (${name}, ${phone}) returning id`))[0].id);
  // What the audit page sends for a client (src/app/sprava/audit, plan phase 7, T6): the card and its bookings now.
  const byClient = async (token: string, clientId: string, page = 1) => {
    const history = await clientBookings(token, clientId);
    if (!history.ok) throw new Error(history.error);
    const result = await listAudit(token, { entityIds: [clientId, ...history.data.map((booking) => booking.id)], page });
    if (!result.ok) throw new Error(result.error);
    return result.data;
  };
  const listed = (page: { entries: { action: string; entityId: string }[] }) => page.entries.map((entry) => [entry.action, entry.entityId]);

  test("L-3/AK2 by client the audit shows its card, its notes also deleted and the bookings assigned to it now, newest first", async () => {
    const token = await signIn();
    const mine = await card("Test Filtr Moje", "777 300 100");
    const other = await card("Test Filtr Cizí", "777 300 200");
    expect(await updateClient(token, { clientId: mine, version: 1, name: "Test Filtr Moje", phone: "777 300 101", address: "" })).toEqual({ ok: true, data: null });
    expect(await addNote(token, { clientId: mine, noteDate: "2026-11-10", text: "Záda." })).toEqual({ ok: true, data: null });
    const noteId = String((await rows(sql`select id from client_notes where client_id = ${mine}`))[0].id);
    expect(await deleteNote(token, { noteId, version: 1 })).toEqual({ ok: true, data: null });
    expect(await addNote(token, { clientId: other, noteDate: "2026-11-10", text: "Cizí." })).toEqual({ ok: true, data: null });
    const booked = await newBooking("11:00");
    expect(await confirmBooking(token, booked, undefined, mine)).toEqual({ ok: true, data: null });
    const foreign = await newBooking("13:00");
    expect(await confirmBooking(token, foreign, undefined, other)).toEqual({ ok: true, data: null });

    expect(listed(await byClient(token, mine))).toEqual([
      ["booking.confirmed", booked],
      ["booking.created", booked],
      ["note.deleted", mine],
      ["note.created", mine],
      ["client.updated", mine],
    ]);

    // Reassigned: the whole history of the booking goes to the new client.
    expect(await assignClient(token, { bookingId: booked, version: 2, client: other })).toEqual({ ok: true, data: null });
    expect(listed(await byClient(token, mine))).toEqual([
      ["note.deleted", mine],
      ["note.created", mine],
      ["client.updated", mine],
    ]);
    const others = listed(await byClient(token, other));
    expect(others.filter(([, id]) => id === booked)).toEqual([
      ["booking.client_assigned", booked],
      ["booking.confirmed", booked],
      ["booking.created", booked],
    ]);
    expect(others.filter(([, id]) => id === foreign).map(([action]) => action)).toEqual(["booking.confirmed", "booking.created"]);
    expect(others.filter(([, id]) => id === other)).toEqual([["note.created", other]]);
    expect(others).toHaveLength(6);

    // Deleted: the link is gone, so are its entries from the client's list (they stay in the audit).
    const asked = await deleteBooking(token, { bookingId: booked, version: 3 });
    if (!asked.ok || asked.data.status !== "needs_confirmation") throw new Error(JSON.stringify(asked));
    expect(await deleteBooking(token, { bookingId: booked, version: 3, confirm: asked.data.fingerprint })).toMatchObject({ ok: true });
    expect(listed(await byClient(token, other)).filter(([, id]) => id === booked)).toEqual([]);
    expect(await rows(sql`select action from audit_log where entity_id = ${booked} and action = 'booking.deleted'`)).toHaveLength(1);
  });

  test("L-3/AK2 by client the list has pages of 50 like the whole audit", async () => {
    const token = await signIn();
    const clientId = await card("Test Filtr Stránky", "777 300 300");
    for (let n = 0; n < 51; n += 1) {
      expect(await addNote(token, { clientId, noteDate: "2026-11-10", text: `Poznámka ${n}.` })).toEqual({ ok: true, data: null });
    }
    const first = await byClient(token, clientId);
    expect(first.entries).toHaveLength(50);
    expect(first.hasNext).toBe(true);
    const ids = first.entries.map((entry) => entry.id);
    expect([...ids].sort((a, b) => b - a)).toEqual(ids);
    const second = await byClient(token, clientId, 2);
    expect(second).toMatchObject({ page: 2, hasNext: false });
    expect(second.entries).toHaveLength(1);
    expect(second.entries[0].id).toBeLessThan(ids[49]);
  });

  test("L-3/AK2 an empty list of IDs finds nothing; a wrong ID is a wrong filter; without login nothing is read", async () => {
    const token = await signIn();
    expect(await listAudit(token, { entityIds: [] })).toEqual({ ok: true, data: { entries: [], page: 1, hasNext: false } });
    for (const entityIds of [["x"], [""], "not-a-list"]) {
      expect(await listAudit(token, { entityIds }), JSON.stringify(entityIds)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
    expect(await listAudit(undefined, { entityIds: [randomUUID()] })).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
  });
});
