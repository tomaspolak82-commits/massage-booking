import { randomUUID } from "node:crypto";
import { createChallenge, pbkdf2, solveChallenge } from "altcha/lib";
import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { inTransaction } from "@/db/transaction";
import { createBooking } from "@/modules/bookings";
import { admitSubmission, issueChallenge } from "@/modules/protection";
import { randomPhone } from "./support";

const { deriveKey } = pbkdf2;

// Protection against robots (spec R-18; plan phase 5, T6 and T7). A shared-* file: other files delete old rows of
// the IP list with their own test clocks, which would change the counts here (runs alone, after the other files).
// Bookings are named "Test Ochrana", on 21-23 December 2026, and removed after every test.
const SERVICE_ID = "6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f"; // seeded by migrations/0001, 60 minutes
const NOW = new Date("2026-11-07T10:00:00Z"); // Saturday, 11:00 in Prague
const clock = () => NOW;
const KEY = String(process.env.ALTCHA_HMAC_KEY);

afterEach(async () => {
  vi.unstubAllEnvs();
  await getDb().execute(sql`delete from bookings where customer_name = 'Test Ochrana'`);
});

const form = (overrides: Record<string, unknown> = {}) => ({
  serviceId: SERVICE_ID,
  location: "studio",
  date: "2026-12-21",
  time: "09:00",
  name: "Test Ochrana",
  phone: randomPhone(),
  formToken: randomUUID(),
  ...overrides,
});
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64");

type Challenge = Awaited<ReturnType<typeof createChallenge>>;
async function solved(options: { expiresAt?: Date | null; key?: string; cost?: number } = {}) {
  const expiresAt = options.expiresAt === null ? undefined : (options.expiresAt ?? new Date(Date.now() + 600_000));
  const challenge = await createChallenge({ algorithm: "PBKDF2/SHA-256", cost: options.cost ?? 1, deriveKey, expiresAt, hmacSignatureSecret: options.key ?? KEY });
  const solution = await solveChallenge({ challenge, deriveKey });
  if (!solution) throw new Error("no solution");
  return { challenge, solution };
}
const send = (input: Record<string, unknown>, altcha: unknown, clientKey = `test-${randomUUID()}`, at = clock) =>
  createBooking(input, at, { altcha, clientKey });
const code = async (result: ReturnType<typeof send>) => {
  const r = await result;
  return r.ok ? "ok" : r.error;
};
const saved = async (formToken: unknown) => (await getDb().execute(sql`select id from bookings where form_token = ${String(formToken)}`)).rows.length;

describe("R-18/AK1 the server refuses a submission without a valid ALTCHA solution and saves nothing", () => {
  test("a valid solution passes", async () => {
    const input = form();
    expect(await code(send(input, encode(await solved())))).toBe("ok");
    expect(await saved(input.formToken)).toBe(1);
  });

  test("R-18/AK1 a challenge issued by the server with its real cost, solved, passes", async () => {
    const issued = await issueChallenge();
    if (!issued.ok) throw new Error(issued.error);
    const challenge = issued.data as Challenge;
    expect(challenge.parameters).toMatchObject({ algorithm: "PBKDF2/SHA-256", cost: 5000 });
    const solution = await solveChallenge({ challenge, deriveKey });
    expect(await code(send(form(), encode({ challenge, solution })))).toBe("ok");
  });

  test.each([
    ["missing", undefined],
    ["empty", ""],
    ["not base64 JSON", "not a payload"],
    ["base64 of a number", encode(42)],
    ["the widget's test mode", encode({ challenge: null, solution: null, test: true })],
    ["far too long", "a".repeat(5000)],
  ])("R-18/AK1 %s", async (_, altcha) => {
    const input = form();
    expect(await code(send(input, altcha))).toBe("BOT_CHECK_FAILED");
    expect(await saved(input.formToken)).toBe(0);
  });

  test("R-18/AK1 a challenge signed with another key (a robot's own, easy challenge)", async () => {
    expect(await code(send(form(), encode(await solved({ key: "a-robot-key-".repeat(8) }))))).toBe("BOT_CHECK_FAILED");
  });

  test("R-18/AK1 a challenge changed after signing (cheaper cost, other nonce)", async () => {
    const { challenge, solution } = await solved({ cost: 2 });
    const cheaper = { ...challenge, parameters: { ...challenge.parameters, cost: 1 } };
    const otherNonce = { ...challenge, parameters: { ...challenge.parameters, nonce: "00".repeat(16) } };
    expect(await code(send(form(), encode({ challenge: cheaper, solution })))).toBe("BOT_CHECK_FAILED");
    expect(await code(send(form(), encode({ challenge: otherNonce, solution })))).toBe("BOT_CHECK_FAILED");
  });

  test("R-18/AK1 a wrong solution (no proof of work)", async () => {
    const { challenge, solution } = await solved();
    expect(await code(send(form(), encode({ challenge, solution: { ...solution, counter: solution.counter + 1 } })))).toBe("BOT_CHECK_FAILED");
    expect(await code(send(form(), encode({ challenge, solution: { counter: 0, derivedKey: "00".repeat(32) } })))).toBe("BOT_CHECK_FAILED");
  });

  test.each([
    ["expired a second ago", new Date(Date.now() - 1000)],
    ["without any expiry", null],
    ["valid for a day (longer than 10 minutes)", new Date(Date.now() + 86_400_000)],
  ])("R-18/AK1 a challenge %s", async (_, expiresAt) => {
    expect(await code(send(form(), encode(await solved({ expiresAt }))))).toBe("BOT_CHECK_FAILED");
  });

  test("R-18/AK1 a solution that already saved a booking is refused for another one", async () => {
    const altcha = encode(await solved());
    expect(await code(send(form(), altcha))).toBe("ok");
    const second = form({ time: "11:00" });
    expect(await code(send(second, altcha))).toBe("BOT_CHECK_USED");
    expect(await saved(second.formToken)).toBe(0);
  });

  // Codex 2026-11-09: a used solution whose expiry passes while the submission waits for the lock, and whose "used"
  // row another booking has meanwhile removed as expired, must not pass. The waiting is skipped here: the check
  // under the lock gets a solution that was valid when checked and has expired since, with no "used" row left.
  test("R-18/AK1 a solution that expired while waiting for the lock is refused under the lock", async () => {
    const expired = { challengeId: randomUUID().replaceAll("-", ""), expiresAt: new Date(Date.now() - 1_000) };
    const result = await inTransaction((tx) => admitSubmission(tx, expired, `test-${randomUUID()}`, clock()));
    expect(result).toEqual({ ok: false, error: "BOT_CHECK_FAILED" });
  });

  test.each([
    ["missing", undefined],
    ["too short", "x".repeat(63)],
  ])("R-18/AK1 with the server key %s the server refuses every booking and issues no challenge", async (_, key) => {
    const altcha = encode(await solved());
    vi.stubEnv("ALTCHA_HMAC_KEY", key);
    expect(await issueChallenge()).toEqual({ ok: false, error: "PROTECTION_UNAVAILABLE" });
    expect(await code(send(form(), altcha))).toBe("PROTECTION_UNAVAILABLE");
  });

  // Changed with the answer to question 66 (Tomáš 2026-11-09): every new submission needs a new proof of work, as
  // R-18/AK3 says; before, a refused booking kept its solution and one solution could try taken times for 10 minutes.
  test("R-18/AK3 a refused booking spends the solution too: the corrected form needs a new one", async () => {
    const altcha = encode(await solved());
    const refused = form({ time: "08:00" });
    expect(await code(send(refused, altcha))).toBe("OUTSIDE_HOURS");
    const corrected = { ...refused, time: "09:00" };
    expect(await code(send(corrected, altcha))).toBe("BOT_CHECK_USED");
    expect(await saved(corrected.formToken)).toBe(0);
    expect(await code(send(corrected, encode(await solved())))).toBe("ok");
  });

  test("R-18/AK3 a submission refused by the address limit spends its solution as well", async () => {
    const altcha = encode(await solved());
    const address = `test-${randomUUID()}`;
    await getDb().execute(
      sql`insert into booking_submissions (client_key, saved_at) select ${address}, now() from generate_series(1, 10)`,
    );
    expect(await code(send(form(), altcha, address))).toBe("IP_LIMIT");
    expect(await code(send(form(), altcha, `test-${randomUUID()}`))).toBe("BOT_CHECK_USED");
  });

  test("R-11/AK2 the same form sent again with a spent solution answers with the booking already saved", async () => {
    const input = form();
    const altcha = encode(await solved());
    const first = await send(input, altcha);
    if (!first.ok) throw new Error(first.error);
    expect(await send(input, altcha)).toEqual(first);
    expect(await send(input, undefined)).toEqual(first);
    expect(await saved(input.formToken)).toBe(1);
  });
});

describe("R-18/AK2 one solution saves at most one booking", () => {
  test("R-18/AK2 the same solution sent twice at the same moment with different form tokens: one booking", async () => {
    for (let round = 0; round < 5; round++) {
      const { challenge, solution } = await solved();
      // The second copy is written differently (other key order, spaces): it is still the same challenge.
      const reordered = Buffer.from(JSON.stringify({ solution, challenge }, null, 1)).toString("base64");
      const results = await Promise.all([send(form({ time: "09:00" }), encode({ challenge, solution })), send(form({ time: "13:00" }), reordered)].map(code));
      expect(results.sort()).toEqual(["BOT_CHECK_USED", "ok"]);
      const rows = await getDb().execute(sql`select id from bookings where customer_name = 'Test Ochrana'`);
      expect(rows.rows).toHaveLength(1);
      await getDb().execute(sql`delete from bookings where customer_name = 'Test Ochrana'`);
    }
  });
});

describe("R-18/AK3 one IP address saves at most 10 bookings per hour", () => {
  // Ten free one-hour slots on two working days (9:00-17:00).
  const slots = [
    ...["09:00", "10:00", "11:00", "12:00", "13:00"].map((time) => ({ date: "2026-12-22", time })),
    ...["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00"].map((time) => ({ date: "2026-12-23", time })),
  ];
  const fromAddress = async (clientKey: string, slot: { date: string; time: string }, at = clock) => code(send(form(slot), encode(await solved()), clientKey, at));

  test("R-18/AK3 the 11th booking within an hour is refused, after an hour it passes; another address is not affected", async () => {
    const address = `test-${randomUUID()}`;
    for (const slot of slots.slice(0, 10)) expect(await fromAddress(address, slot)).toBe("ok");
    expect(await fromAddress(address, slots[10])).toBe("IP_LIMIT");
    expect(await fromAddress(`test-${randomUUID()}`, slots[10])).toBe("ok");
    const hourLater = () => new Date(NOW.getTime() + 60 * 60_000 + 1000);
    expect(await fromAddress(address, slots[11], hourLater)).toBe("ok");
  });

  test("R-18/AK3 refused submissions do not count, only saved bookings", async () => {
    const address = `test-${randomUUID()}`;
    for (let i = 0; i < 12; i++) expect(await fromAddress(address, { date: "2026-12-22", time: "08:00" })).toBe("OUTSIDE_HOURS");
    for (const slot of slots.slice(0, 10)) expect(await fromAddress(address, slot)).toBe("ok");
  });

  test("R-18/AK3 two submissions at the same moment when one place is left: exactly one is saved", async () => {
    const address = `test-${randomUUID()}`;
    for (const slot of slots.slice(0, 9)) expect(await fromAddress(address, slot)).toBe("ok");
    const results = await Promise.all([fromAddress(address, slots[9]), fromAddress(address, slots[10])]);
    expect(results.sort()).toEqual(["IP_LIMIT", "ok"]);
  });
});
