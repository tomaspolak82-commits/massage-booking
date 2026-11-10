import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { AUDIT_ACTIONS, AUDIT_PAGE_SIZE, listAudit } from "@/modules/audit";
import { login } from "@/modules/auth";
import { texts } from "@/texts/cs";
import { setOwnerPassword } from "../../scripts/owner-set-password.mjs";

// The owner's audit list (spec M-9, L-3/AK1). It logs in as the owner, so it is a shared-* file (runs after the
// other files, one at a time). Its entries are written directly with an entity ID of their own, and every list is
// filtered by that ID, so entries of other tests never get in.
const PASSWORD = "correct horse battery staple";
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
let token: string;

async function rows(query: ReturnType<typeof sql>) {
  return (await getDb().execute(query)).rows as Record<string, unknown>[];
}
beforeAll(async () => {
  await setOwnerPassword(pool, PASSWORD);
  await getDb().execute(sql`delete from login_attempts`);
  const session = await login(PASSWORD, `test-${randomUUID()}`);
  if (!session.ok) throw new Error(session.error);
  token = session.data.token;
});
afterAll(() => pool.end());

// `count` entries of one entity at one moment (as in one transaction), the n-th with {"n": "<n>"}.
async function writeEntries(entityId: string, count: number, at = "2001-03-01T10:00:00Z", action = "block.created") {
  await pool.query(
    `insert into audit_log (occurred_at, action, actor, entity_id, after)
     select $1::timestamptz, $2, 'owner', $3, jsonb_build_object('n', n::text) from generate_series(1, $4) as n`,
    [at, action, entityId, count],
  );
}
async function page(filter: Record<string, unknown>) {
  const result = await listAudit(token, filter);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

describe("audit log", () => {
  test("M-9/AK1 every action of the closed list has its Czech text; the database refuses an action outside the list", async () => {
    expect(Object.keys(texts.audit.actions).sort()).toEqual([...AUDIT_ACTIONS].sort());
    for (const action of AUDIT_ACTIONS) expect(texts.audit.actions[action].trim(), action).not.toBe("");
    // Every action the code has written so far is on the list (the constraint would have refused it otherwise).
    const written = await rows(sql`select distinct action from audit_log`);
    for (const { action } of written) expect(AUDIT_ACTIONS).toContain(action);
    await expect(pool.query("insert into audit_log (action, actor, entity_id) values ('booking.exploded', 'owner', 'x')")).rejects.toMatchObject({ code: "23514" });
  });

  test("L-3/AK1 the log has indexes by date, by action and date, and by booking (database catalogue)", async () => {
    const indexes = (await rows(sql`select indexdef from pg_indexes where tablename = 'audit_log'`)).map((row) => String(row.indexdef));
    expect(indexes.some((def) => /\(occurred_at\)$/.test(def))).toBe(true);
    expect(indexes.some((def) => /\(action, occurred_at\)$/.test(def))).toBe(true);
    expect(indexes.some((def) => /\(entity_id\)$/.test(def))).toBe(true);
  });

  test("L-3/AK1 50 entries make one page; the 51st opens a second page; entries of one moment keep a fixed order, newest first", async () => {
    const fifty = randomUUID();
    await writeEntries(fifty, AUDIT_PAGE_SIZE);
    const only = await page({ entityId: fifty });
    expect(only.entries).toHaveLength(50);
    expect(only.hasNext).toBe(false);
    expect((await page({ entityId: fifty, page: 2 })).entries).toEqual([]);

    const fiftyOne = randomUUID();
    await writeEntries(fiftyOne, AUDIT_PAGE_SIZE + 1);
    const first = await page({ entityId: fiftyOne });
    expect(first).toMatchObject({ page: 1, hasNext: true });
    expect(first.entries).toHaveLength(50);
    // Same moment: the later written (higher id) comes first, the same way every time.
    expect(first.entries.map((entry) => entry.after?.n)).toEqual(Array.from({ length: 50 }, (_, i) => String(51 - i)));
    expect((await page({ entityId: fiftyOne })).entries.map((entry) => entry.id)).toEqual(first.entries.map((entry) => entry.id));
    const second = await page({ entityId: fiftyOne, page: "2" });
    expect(second).toMatchObject({ page: 2, hasNext: false });
    expect(second.entries.map((entry) => entry.after?.n)).toEqual(["1"]);

    // Newest first across moments.
    const mixed = randomUUID();
    await writeEntries(mixed, 1, "2001-03-01T10:00:00Z");
    await writeEntries(mixed, 1, "2001-03-02T10:00:00Z");
    expect((await page({ entityId: mixed })).entries.map((entry) => entry.occurredAt)).toEqual([new Date("2001-03-02T10:00:00Z"), new Date("2001-03-01T10:00:00Z")]);
  });

  test("L-3/AK1 the list never reads more than 51 rows: its query has the limit, also without any filter", async () => {
    // The result alone cannot show it (the page is cut to 50 anyway), so the test reads the SQL sent to the database.
    const spy = vi.spyOn(pg.Client.prototype, "query");
    try {
      for (const filter of [{}, { page: 3 }]) {
        spy.mockClear();
        await page(filter);
        // Drizzle sends { text } and the values as the second argument.
        const sent = spy.mock.calls
          .map((call): { text: string; values?: unknown[] } => {
            const [config, values] = call as unknown as [string | { text: string; values?: unknown[] }, unknown[] | undefined];
            return typeof config === "string" ? { text: config, values } : { text: config.text, values: config.values ?? values };
          })
          .filter((query) => /from "audit_log"/.test(query.text));
        expect(sent, JSON.stringify(filter)).toHaveLength(1);
        const limit = /limit \$(\d+)/.exec(sent[0].text);
        expect(limit, sent[0].text).not.toBeNull();
        expect(sent[0].values?.[Number(limit?.[1]) - 1]).toBe(AUDIT_PAGE_SIZE + 1);
      }
    } finally {
      spy.mockRestore();
    }
  });

  test("L-3/AK1 the period is whole Prague days, both included; the action filters too", async () => {
    const id = randomUUID();
    // Midnight in Prague on 2001-01-01 is 2000-12-31 23:00 UTC (winter time).
    for (const at of ["2000-12-31T22:59:00Z", "2000-12-31T23:00:00Z", "2001-01-01T22:59:00Z", "2001-01-01T23:00:00Z"]) await writeEntries(id, 1, at);
    await writeEntries(id, 1, "2001-01-01T12:00:00Z", "block.removed");
    const times = async (filter: Record<string, unknown>) => (await page({ entityId: id, ...filter })).entries.map((entry) => entry.occurredAt.toISOString());

    expect(await times({ from: "2001-01-01", to: "2001-01-01" })).toEqual(["2001-01-01T22:59:00.000Z", "2001-01-01T12:00:00.000Z", "2000-12-31T23:00:00.000Z"]);
    expect(await times({ from: "2001-01-02" })).toEqual(["2001-01-01T23:00:00.000Z"]);
    expect(await times({ to: "2000-12-31" })).toEqual(["2000-12-31T22:59:00.000Z"]);
    expect(await times({ action: "block.removed" })).toEqual(["2001-01-01T12:00:00.000Z"]);
    expect(await times({ from: "", to: "", action: "" })).toHaveLength(5);
  });

  test("L-3/AK1 a wrong filter and a missing login read nothing", async () => {
    for (const filter of [{ from: "1. 1. 2001" }, { action: "booking.exploded" }, { page: 0 }, { page: "x" }, { entityId: "x".repeat(101) }]) {
      expect(await listAudit(token, filter), JSON.stringify(filter)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
    for (const missing of [undefined, "", "made-up-token"]) {
      expect(await listAudit(missing, {})).toEqual({ ok: false, error: "NOT_LOGGED_IN" });
    }
  });
});
