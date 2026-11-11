import pg from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

// The deployed app connects as massage_runtime (plan phase 2, decision 7). Here the test switches to that role
// inside a transaction that is always rolled back, and checks what it may and may not do.
// Needs the role in the test database server: scripts/db/runtime-role-test.sql (README; CI does it itself).
const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

beforeAll(async () => {
  await client.connect();
  const { rows } = await client.query("select pg_has_role(current_user, 'massage_runtime', 'member') as member from pg_roles where rolname = 'massage_runtime'");
  if (rows[0]?.member !== true) {
    throw new Error("role massage_runtime is missing or not granted to the test user: run scripts/db/runtime-role-test.sql (see README)");
  }
});
afterAll(() => client.end());

async function asRuntime(statement: string) {
  await client.query("begin");
  try {
    await client.query("set local role massage_runtime");
    return await client.query(statement);
  } finally {
    await client.query("rollback");
  }
}

// A fixed far-future time: "tomorrow" collided with bookings the browser tests leave for tomorrow.
const booking = `insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at, customer_name, customer_phone, form_token)
  values ('${SERVICE_ID}', 'Klasická masáž zad', 60, 700, '2035-01-08 09:00+01', '2035-01-08 10:00+01', 'Role Test', '777 000 111', gen_random_uuid())`;

describe("restricted application role massage_runtime", () => {
  test.each([
    ["read services", "select * from services"],
    ["create a booking", booking],
    ["confirm a booking", "update bookings set status = 'confirmed' where id is null"],
    ["write and read the audit log", "insert into audit_log (action, actor, entity_id) values ('booking.created', 'client', 'x') returning id"],
    ["read the owner password hash", "select password_hash from owner"],
    ["create and delete a session", "with s as (insert into sessions (token_hash, expires_at, password_set_at) values ('role-test', now(), now()) returning token_hash) delete from sessions where token_hash in (select token_hash from s)"],
    ["record and clean login attempts", "with a as (insert into login_attempts (client_key) values ('role-test') returning id) update login_attempts set succeeded = true where id in (select id from a)"],
    ["read the schedule, rules and blocks", "select * from weekly_schedule, booking_rules, blocks"],
    ["change the schedule, rules and contact", "with a as (update weekly_schedule set opens_at = opens_at returning 1), b as (update booking_rules set cutoff_hour = 12 returning 1) update contact set phone = phone"],
    ["add, change and delete an unused service", `with s as (insert into services (name, description, duration_minutes, price_czk)
      values ('Role test', 'Role test.', 30, 100) returning id), u as (update services set price_czk = 200 where id in (select id from s) returning id)
      delete from services where id in (select id from u)`],
    ["delete old login attempts", "delete from login_attempts where attempted_at < now() - interval '1 year'"],
    // Plan phase 6, T5 (spec M-5/AK1): the owner adds and removes blocks.
    ["add and remove a block", "with b as (insert into blocks (starts_at, ends_at) values (now(), now() + interval '1 hour') returning id) delete from blocks where id in (select id from b)"],
    // Plan phase 6, T6 (spec M-11/AK1): the owner deletes a booking for good; the audit log stays insert-only.
    ["delete a booking", "delete from bookings where id is null"],
    // Plan phase 7, T7 (spec M-6): clients are created and changed; notes are added, changed and deleted.
    ["create and change a client", "with c as (insert into clients (name, phone) values ('Role Test', '777 000 111') returning id) update clients set version = version + 1 where id in (select id from c)"],
    ["add, change and delete a note", "with c as (insert into clients (name, phone) values ('Role Test', '777 000 111') returning id), n as (insert into client_notes (client_id, note_date, text) select id, '2035-01-08', 'Role test.' from c returning id), u as (update client_notes set text = 'Role test 2.' where id in (select id from n) returning id) delete from client_notes where id in (select id from u)"],
  ])("may %s", async (_, statement) => {
    await expect(asRuntime(statement)).resolves.toBeDefined();
  });

  test.each([
    ["change the schema", "create table intruder (id int)"],
    ["drop a table", "drop table bookings"],
    ["rewrite the audit log", "update audit_log set actor = 'owner'"],
    ["delete from the audit log", "delete from audit_log"],
    ["empty the audit log", "truncate audit_log"],
    ["add a schedule row", "insert into weekly_schedule (weekday) values (8)"],
    ["delete the booking rules", "delete from booking_rules"],
    ["delete the contact", "delete from contact"],
    ["change a block", "update blocks set ends_at = ends_at"],
    ["change the owner password", "update owner set password_hash = 'x'"],
    ["read the migration history", "select * from drizzle.__drizzle_migrations"],
  ])("may not %s", async (_, statement) => {
    // 42501 = insufficient_privilege: refused for lack of rights, not for any other reason
    await expect(asRuntime(statement)).rejects.toMatchObject({ code: "42501" });
  });

  // Plan phase 9, T5 (spec M-6/AK8, M-6/AK3 changed 2026-11-11): the role really deletes a client without bookings
  // with its notes; in two statements, because one statement cannot see the row its own CTE inserted (Codex review).
  test("M-6/AK8 the application role deletes a client without bookings and its notes", async () => {
    await client.query("begin");
    try {
      await client.query("set local role massage_runtime");
      const { rows } = await client.query("insert into clients (name, phone) values ('Role Test', '777 000 111') returning id");
      await client.query("insert into client_notes (client_id, note_date, text) values ($1, '2035-01-08', 'Role test.')", [rows[0].id]);
      expect((await client.query("delete from client_notes where client_id = $1 returning id", [rows[0].id])).rowCount).toBe(1);
      expect((await client.query("delete from clients where id = $1 returning id", [rows[0].id])).rowCount).toBe(1);
    } finally {
      await client.query("rollback");
    }
  });

  test("M-6/AK8 a client with any booking, also a cancelled one, cannot be deleted even directly in the database", async () => {
    for (const status of ["pending", "confirmed", "cancelled"]) {
      await client.query("begin");
      try {
        await client.query("set local role massage_runtime");
        const { rows } = await client.query(
          `with c as (insert into clients (name, phone) values ('Role Test', '777 000 111') returning id),
            b as (insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at,
              customer_name, customer_phone, status, cancelled_by, form_token, client_id)
              select '6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f', 'Role test', 60, 100, '2031-03-04 09:00+01', '2031-03-04 10:00+01', 'Role Test', '777 000 111', '${status}',
                ${status === "cancelled" ? "'owner'" : "null"}, gen_random_uuid(), id from c)
            select id from c`,
        );
        // 23503 = foreign_key_violation: the booking keeps the client, not missing rights
        await expect(client.query("delete from clients where id = $1", [rows[0].id])).rejects.toMatchObject({ code: "23503" });
      } finally {
        await client.query("rollback");
      }
    }
  });

  test("R-15/AK2 a service with any booking, also a cancelled one, cannot be deleted even directly in the database", async () => {
    for (const status of ["pending", "confirmed", "cancelled"]) {
      const statement = `with s as (insert into services (name, description, duration_minutes, price_czk)
          values ('Role test', 'Role test.', 60, 100) returning id),
        b as (insert into bookings (service_id, service_name, service_duration_minutes, service_price_czk, starts_at, ends_at,
          customer_name, customer_phone, status, cancelled_by, form_token)
          select id, 'Role test', 60, 100, '2031-03-03 09:00+01', '2031-03-03 10:00+01', 'Role Test', '777 000 111', '${status}',
            ${status === "cancelled" ? "'owner'" : "null"}, gen_random_uuid() from s)
        select id from s`;
      await client.query("begin");
      try {
        await client.query("set local role massage_runtime");
        const { rows } = await client.query(statement);
        // 23503 = foreign_key_violation: the booking keeps the service, not missing rights
        await expect(client.query("delete from services where id = $1", [rows[0].id])).rejects.toMatchObject({ code: "23503" });
      } finally {
        await client.query("rollback");
      }
    }
  });
});
