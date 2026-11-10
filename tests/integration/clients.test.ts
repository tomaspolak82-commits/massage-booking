import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, describe, expect, test } from "vitest";

// The card file in the database (spec M-6, plan phase 7, steps 3 to 5). Rows written here use their own IDs and
// a far-future date, and every test removes what it wrote, so other tests never see them.
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
afterAll(() => pool.end());

// 23514 = check_violation (PostgreSQL error codes)
const refusedByCheck = { code: "23514" };

describe("card file in the database", () => {
  test("M-6/AK4 the database takes a client only with a name, a phone in the stored form and an optional address of 5 to 200 characters", async () => {
    const refused = [
      ["", "777 123 456", null],
      [" Jana", "777 123 456", null],
      ["J".repeat(101), "777 123 456", null],
      ["Jana", "777123456", null],
      ["Jana", "077 123 456", null],
      ["Jana", "777 123 456", "Brno"],
      ["Jana", "777 123 456", " Brno 1"],
      ["Jana", "777 123 456", "B".repeat(201)],
    ];
    for (const [name, phone, address] of refused) {
      await expect(pool.query("insert into clients (name, phone, address) values ($1, $2, $3)", [name, phone, address]), `${name}|${phone}|${address}`).rejects.toMatchObject(
        refusedByCheck,
      );
    }
    const { rows } = await pool.query(
      "insert into clients (name, phone, address) values ($1, '777 123 456', null), ($2, '777 123 456', $3), ($4, '777 123 456', $5) returning id",
      ["J".repeat(100), "Jana", "Brno1", "Jana", "B".repeat(200)],
    );
    expect(rows).toHaveLength(3);
    await pool.query("delete from clients where id = any($1)", [rows.map((row) => row.id)]);
  });

  test("M-6/AK5 the database takes a note of 1 to 2 000 characters only for an existing client", async () => {
    const { rows } = await pool.query("insert into clients (name, phone) values ('Test Kartotéka', '777 123 456') returning id");
    const clientId = rows[0].id;
    try {
      for (const text of ["", " záda", "x".repeat(2001)]) {
        await expect(pool.query("insert into client_notes (client_id, note_date, text) values ($1, '2035-01-08', $2)", [clientId, text])).rejects.toMatchObject(refusedByCheck);
      }
      // 23503 = foreign_key_violation: no note without its client
      await expect(pool.query("insert into client_notes (client_id, note_date, text) values ($1, '2035-01-08', 'Záda.')", [randomUUID()])).rejects.toMatchObject({ code: "23503" });
      await pool.query("insert into client_notes (client_id, note_date, text) values ($1, '2035-01-08', 'x'), ($1, '2035-01-08', $2)", [clientId, "x".repeat(2000)]);
    } finally {
      await pool.query("delete from client_notes where client_id = $1", [clientId]);
      await pool.query("delete from clients where id = $1", [clientId]);
    }
  });

  test("M-6/AK5 no audit entry of the card file holds contacts or the text of a note; the database refuses one that does", async () => {
    const id = randomUUID();
    const refused = [
      ["client.created", "after", { name: "Jana Nováková" }],
      ["client.updated", "after", { changed: "Jana Nováková" }],
      ["client.updated", "before", { changed: "name" }],
      ["client.updated", "after", { noteId: { phone: "777 123 456" } }],
      ["note.created", "after", { text: "Bolí ji záda." }],
      ["note.updated", "after", { noteDate: 1 }],
      ["note.deleted", "before", ["Bolí ji záda."]],
    ] as const;
    try {
      for (const [action, column, value] of refused) {
        await expect(
          pool.query(`insert into audit_log (action, actor, entity_id, ${column}) values ($1, 'owner', $2, $3)`, [action, id, JSON.stringify(value)]),
          JSON.stringify(value),
        ).rejects.toMatchObject(refusedByCheck);
      }
      const allowed = [
        ["client.created", null],
        ["client.updated", { changed: "name,phone,address" }],
        ["note.created", { noteId: randomUUID(), noteDate: "2035-01-08" }],
        ["note.updated", { noteId: randomUUID(), noteDate: "2035-01-09", changed: "text" }],
        // A booking of the card file names its client by ID (plan phase 7, T5).
        ["booking.client_assigned", { clientId: randomUUID() }],
      ] as const;
      for (const [action, after] of allowed) {
        await pool.query("insert into audit_log (action, actor, entity_id, after) values ($1, 'owner', $2, $3)", [action, id, after && JSON.stringify(after)]);
      }
    } finally {
      // The test database only (R-20): the application role cannot delete audit entries, the test user can.
      await pool.query("delete from audit_log where entity_id = $1", [id]);
    }
  });

  test("M-6/AK5 L-1 an ID or a date of the card file holds only an ID or a date, never text (Codex review of phase 7)", async () => {
    const id = randomUUID();
    const refused = [
      ["note.created", "after", { noteId: "Bolí ji záda.", noteDate: "2035-01-08" }],
      ["note.created", "after", { noteId: randomUUID(), noteDate: "Bolí ji záda." }],
      ["note.deleted", "before", { noteId: randomUUID(), noteDate: "2035-01-08 záda" }],
      ["note.updated", "before", { noteId: `${randomUUID()} záda`, noteDate: "2035-01-08" }],
      ["booking.client_assigned", "after", { clientId: "Jana Nováková" }],
      ["booking.confirmed", "after", { status: "confirmed", clientId: "777 123 456" }],
      ["booking.client_assigned", "before", { clientId: randomUUID().toUpperCase() }],
    ] as const;
    try {
      for (const [action, column, value] of refused) {
        await expect(
          pool.query(`insert into audit_log (action, actor, entity_id, ${column}) values ($1, 'owner', $2, $3)`, [action, id, JSON.stringify(value)]),
          JSON.stringify(value),
        ).rejects.toMatchObject(refusedByCheck);
      }
    } finally {
      await pool.query("delete from audit_log where entity_id = $1", [id]);
    }
  });
});
