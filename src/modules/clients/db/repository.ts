import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { queries, type Tx } from "@/db/transaction";
import { clients } from "./schema";

const summary = { id: clients.id, name: clients.name, phone: clients.phone };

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

export async function exists(tx: Tx, id: string): Promise<boolean> {
  const rows = await queries(tx).select({ id: clients.id }).from(clients).where(eq(clients.id, id));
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
