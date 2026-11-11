import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { inTransaction, queries, type Tx } from "@/db/transaction";
import { clientNotes, clients } from "./schema";

const summary = { id: clients.id, name: clients.name, phone: clients.phone };

// The clients module owns the transactions of the card file (M-6/AK4, AK5); the audit joins them through its api.ts.
export function withTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return inTransaction(work);
}

// Czech alphabetical order: Č after C, Ch after H (predefined ICU collation, docs/decisions.md 2026-11-10).
// The ID decides between two cards of the same name, so the order is always the same.
export function findAll() {
  return getDb()
    .select(summary)
    .from(clients)
    .orderBy(sql`${clients.name} collate "cs-x-icu"`, clients.id);
}

// For the n-th person (n from 1) the clients with the same stored phone or the same name, case and accents aside
// (collation clients_name_match, migration 0017). One query for the whole pending bar.
export async function findMatching(people: { name: string; phone: string }[]): Promise<{ n: number; id: string }[]> {
  if (people.length === 0) return [];
  // Drizzle turns a JS array into a list of parameters, so each array is built from them in SQL.
  const array = (values: string[]) => sql`array[${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )}]::text[]`;
  const names = array(people.map((person) => person.name));
  const phones = array(people.map((person) => person.phone));
  const result = await getDb().execute(sql`
    select p.n::int as n, c.id
    from unnest(${names}, ${phones}) with ordinality as p(name, phone, n)
    join ${clients} c on c.phone = p.phone or c.name = p.name collate "clients_name_match"
    order by p.n, c.name collate "cs-x-icu", c.id`);
  return result.rows as { n: number; id: string }[];
}

// The card held (FOR KEY SHARE) until the end of the caller's transaction: a client being deleted meanwhile is waited
// for and then not found, one found here cannot be deleted before the caller commits (spec M-6/AK8, plan phase 9, T3;
// docs/decisions.md, PostgreSQL row locks, 2026-11-11).
export async function exists(tx: Tx, id: string): Promise<boolean> {
  const rows = await queries(tx).select({ id: clients.id }).from(clients).where(eq(clients.id, id)).for("key share");
  return rows.length === 1;
}

export async function insertClient(tx: Tx, values: { name: string; phone: string; address: string | null }): Promise<string> {
  const rows = await queries(tx).insert(clients).values(values).returning({ id: clients.id });
  return rows[0].id;
}

// The same rule as findMatching for one person, inside the caller's transaction (M-6/AK6).
export async function findMatchingIn(tx: Tx, name: string, phone: string): Promise<string[]> {
  const rows = await queries(tx)
    .select({ id: clients.id })
    .from(clients)
    .where(sql`${clients.phone} = ${phone} or ${clients.name} = ${name} collate "clients_name_match"`)
    .orderBy(sql`${clients.name} collate "cs-x-icu"`, clients.id);
  return rows.map((row) => row.id);
}

const contacts = { ...summary, address: clients.address, version: clients.version };

// Held (FOR KEY SHARE) until the reading transaction ends, so a deletion cannot remove the notes between reading the
// contacts and reading the notes (Codex review of phase 9).
export async function findCard(tx: Tx, id: string) {
  const rows = await queries(tx).select(contacts).from(clients).where(eq(clients.id, id)).for("key share");
  return rows[0];
}

// The card locked until the end of the transaction: of two edits sent at once the second waits, then sees the
// raised version and changes nothing (M-6/AK4).
export async function lockCard(tx: Tx, id: string) {
  const rows = await queries(tx).select(contacts).from(clients).where(eq(clients.id, id)).for("update");
  return rows[0];
}

export async function saveContacts(tx: Tx, id: string, values: { name: string; phone: string; address: string | null }) {
  await queries(tx)
    .update(clients)
    .set({ ...values, version: sql`${clients.version} + 1` })
    .where(eq(clients.id, id));
}

// Newest massage first; notes of the same day newest written first, the ID keeps the order fixed (M-6/AK5).
export function findNotes(tx: Tx, clientId: string) {
  return queries(tx)
    .select({ id: clientNotes.id, noteDate: clientNotes.noteDate, text: clientNotes.text, version: clientNotes.version })
    .from(clientNotes)
    .where(eq(clientNotes.clientId, clientId))
    .orderBy(desc(clientNotes.noteDate), desc(clientNotes.createdAt), desc(clientNotes.id));
}

export async function insertNote(tx: Tx, values: { clientId: string; noteDate: string; text: string }): Promise<string> {
  const rows = await queries(tx).insert(clientNotes).values(values).returning({ id: clientNotes.id });
  return rows[0].id;
}

// The note locked until the end of the transaction, as lockCard.
export async function lockNote(tx: Tx, id: string) {
  const rows = await queries(tx)
    .select({ clientId: clientNotes.clientId, noteDate: clientNotes.noteDate, text: clientNotes.text, version: clientNotes.version })
    .from(clientNotes)
    .where(eq(clientNotes.id, id))
    .for("update");
  return rows[0];
}

export async function saveNote(tx: Tx, id: string, values: { noteDate: string; text: string }) {
  await queries(tx)
    .update(clientNotes)
    .set({ ...values, version: sql`${clientNotes.version} + 1` })
    .where(eq(clientNotes.id, id));
}

export async function removeNote(tx: Tx, id: string, version: number) {
  await queries(tx)
    .delete(clientNotes)
    .where(and(eq(clientNotes.id, id), eq(clientNotes.version, version)));
}

// The notes of a card locked until the end of the transaction (spec M-6/AK8): an edit of a note sent at the same
// moment is waited for, so the fingerprint of the deletion sees its new version and asks again.
export function lockNotesOf(tx: Tx, clientId: string) {
  return queries(tx)
    .select({ id: clientNotes.id, version: clientNotes.version })
    .from(clientNotes)
    .where(eq(clientNotes.clientId, clientId))
    .orderBy(clientNotes.id)
    .for("update");
}

// A card and its notes deleted together (spec M-6/AK8). A booking pointing to the card makes the foreign key refuse
// it; the deletion runs in a savepoint, so the notes stay too and the transaction stays usable (as deleteService).
// 23503 = foreign_key_violation (PostgreSQL error codes).
export async function removeCard(tx: Tx, id: string): Promise<"deleted" | "has_bookings"> {
  try {
    await queries(tx).transaction(async (savepoint) => {
      await savepoint.delete(clientNotes).where(eq(clientNotes.clientId, id));
      await savepoint.delete(clients).where(eq(clients.id, id));
    });
    return "deleted";
  } catch (error) {
    if ((error as { cause?: { code?: string } }).cause?.code === "23503") return "has_bookings";
    throw error;
  }
}
