import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { login, logout, requireOwner } from "@/modules/auth";
import * as bookingsModule from "@/modules/bookings";
import { bookingDetail, bookingOptions, cancelBooking, confirmBooking, createBooking, ownerOverview } from "@/modules/bookings";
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
  // This file books only on 2026-11-12 (one booking per test); other test files use other days.
  await getDb().execute(sql`delete from bookings where starts_at >= '2026-11-12' and starts_at < '2026-11-13'`);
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
    confirmBooking: "owner changes an existing booking",
    cancelBooking: "owner changes an existing booking",
  } as const;
  const CHANGES_EXISTING = {
    confirmBooking: (token: string | undefined, id: string) => bookingsModule.confirmBooking(token, id),
    cancelBooking: (token: string | undefined, id: string) => bookingsModule.cancelBooking(token, { bookingId: id, version: 1, cancelledBy: "owner" }),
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
