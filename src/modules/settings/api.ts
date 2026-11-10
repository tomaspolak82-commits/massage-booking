import "server-only";
import type { Tx } from "@/db/transaction";
import { recordAudit, recordChange } from "@/modules/audit";
import { requireOwner } from "@/modules/auth";
import { fail, ok, type Result } from "@/shared/result";
import {
  type AvailabilitySettings,
  type Block,
  type BlockError,
  ContactInput,
  type DayHours,
  type OwnerSettings,
  RulesInput,
  ScheduleInput,
  type ScheduleProblem,
  type SettingsError,
  type StoredBlock,
} from "./contracts";
import {
  deleteBlock,
  findBlocks,
  findBlocksWithIds,
  findContactPhone,
  findRules,
  findSchedule,
  insertBlock,
  lockSettingsWrites,
  updateContactPhone,
  updateDay,
  updateRules,
  withTransaction,
} from "./db/repository";
import { scheduleProblems, storedDay } from "./domain/schedule";

const hhmm = (value: string | null) => value?.slice(0, 5) ?? null;

// Schedule and rule parameters, read inside the caller's transaction (spec R-02 to R-05).
// The migrations insert all seven days and the single rules row; a missing row is a broken database.
export async function getAvailabilitySettings(tx: Tx): Promise<Result<AvailabilitySettings, never>> {
  const [days, rules] = await Promise.all([findSchedule(tx), findRules(tx)]);
  if (days.length !== 7 || !rules) throw new Error("settings rows are missing");
  // A closed day may keep its last times for the owner (M-8/AK6); for the offer it is closed.
  const schedule = days.map((day): DayHours => {
    const opensAt = hhmm(day.opensAt);
    const closesAt = hhmm(day.closesAt);
    return !day.closed && opensAt && closesAt ? { opensAt, closesAt } : null;
  });
  const { travelPauseMinutes, homePauseMinutes, slotIntervalMinutes, cutoffHour, maxDaysAhead, maxBookingsPerPhone } = rules;
  return ok({ schedule, rules: { travelPauseMinutes, homePauseMinutes, slotIntervalMinutes, cutoffHour, maxDaysAhead, maxBookingsPerPhone } });
}

// Blocks overlapping [from, to), read inside the caller's transaction (spec R-01).
export async function listBlocks(tx: Tx, from: Date, to: Date): Promise<Result<Block[], never>> {
  return ok(await findBlocks(tx, from, to));
}

// The same with IDs, for the owner's page of blocks (bookings.ownerBlocks, M-5/AK1).
export async function listStoredBlocks(tx: Tx, from: Date, to: Date): Promise<Result<StoredBlock[], never>> {
  return ok(await findBlocksWithIds(tx, from, to));
}

// A new block, written inside the caller's transaction (bookings.addBlock, plan phase 6, T5), which has taken the
// availability lock and warned about the bookings it covers (R-14). The audit entry is written with it (M-5/AK1).
export async function addBlock(tx: Tx, range: { startsAt: Date; endsAt: Date }): Promise<Result<{ id: string }, BlockError>> {
  if (range.endsAt.getTime() <= range.startsAt.getTime()) return fail("BLOCK_ENDS_BEFORE_START");
  const saved = await insertBlock(tx, range);
  if (!saved) throw new Error("block was not inserted");
  await recordAudit(tx, {
    action: "block.created",
    actor: "owner",
    entityId: saved.id,
    before: null,
    after: { startsAt: range.startsAt.toISOString(), endsAt: range.endsAt.toISOString() },
  });
  return ok(saved);
}

// Removes a block inside the caller's transaction (bookings.removeBlock); its time is offered again (M-5/AK1).
export async function removeBlock(tx: Tx, id: string): Promise<Result<null, "BLOCK_NOT_FOUND">> {
  const removed = await deleteBlock(tx, id);
  if (!removed) return fail("BLOCK_NOT_FOUND");
  await recordAudit(tx, {
    action: "block.removed",
    actor: "owner",
    entityId: id,
    before: { startsAt: removed.startsAt.toISOString(), endsAt: removed.endsAt.toISOString() },
    after: null,
  });
  return ok(null);
}

// Phone number for clients (spec F-6/AK2, M-8/AK4). The migration inserts the single row.
export async function getContactPhone(): Promise<Result<string, never>> {
  const phone = await findContactPhone();
  if (!phone) throw new Error("contact row is missing");
  return ok(phone);
}

// --- The owner's settings page (spec M-8). Every save checks the login on the server (Z-2), takes the
// availability lock and writes audit entries with the changed values in the same transaction (L-1/AK4).

export async function getOwnerSettings(sessionToken: string | undefined): Promise<Result<OwnerSettings, "NOT_LOGGED_IN">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  return withTransaction(async (tx) => {
    const settings = await getAvailabilitySettings(tx);
    const days = await findSchedule(tx);
    const phone = await findContactPhone(tx);
    if (!settings.ok || !phone) throw new Error("settings rows are missing");
    const schedule = days.map((day) => ({ closed: day.closed, opensAt: hhmm(day.opensAt), closesAt: hhmm(day.closesAt) }));
    return ok({ schedule, rules: settings.data.rules, contactPhone: phone });
  });
}

// Which days of a schedule from the settings page are wrong and why (spec M-8/AK2), so the page can say it at
// each day. Input that is not a schedule at all has no day to point at: INVALID_INPUT.
export function checkSchedule(input: unknown): Result<ScheduleProblem[], "INVALID_INPUT"> {
  const parsed = ScheduleInput.safeParse(input);
  return parsed.success ? ok(scheduleProblems(parsed.data)) : fail("INVALID_INPUT");
}

// Each stored value on its own, so the audit keeps only what changed (L-1/AK4), also times kept on a closed day.
type StoredDay = { closed: boolean; opensAt: string | null; closesAt: string | null };
const dayValue = (day: StoredDay) => ({ closed: day.closed ? "yes" : "no", opensAt: day.opensAt ?? "", closesAt: day.closesAt ?? "" });

// A schedule from the settings page checked as a whole: the first wrong day's error, or the working hours it would
// give, Monday first, null for a closed day (spec M-8/AK2). bookings.saveSchedule needs them to find the bookings
// the new schedule would leave outside the hours before saving it (M-10/AK1, plan phase 6, T5).
export function scheduleHours(input: unknown): Result<DayHours[], SettingsError> {
  const parsed = ScheduleInput.safeParse(input);
  if (!parsed.success) return fail("INVALID_INPUT");
  const [problem] = scheduleProblems(parsed.data);
  if (problem) return fail(problem.error);
  return ok(parsed.data.map((day): DayHours => (day.closed ? null : { opensAt: day.opensAt, closesAt: day.closesAt })));
}

// All seven days at once, so the schedule is never saved half changed. One audit entry per changed day.
// Written inside the caller's transaction (bookings.saveSchedule), which has checked the login, taken the
// availability lock and warned about the bookings outside the new hours (M-10/AK1, T5).
export async function replaceSchedule(tx: Tx, input: unknown): Promise<Result<null, SettingsError>> {
  const parsed = ScheduleInput.safeParse(input);
  if (!parsed.success) return fail("INVALID_INPUT");
  const [problem] = scheduleProblems(parsed.data);
  if (problem) return fail(problem.error);

  const current = await findSchedule(tx);
  if (current.length !== 7) throw new Error("settings rows are missing");
  for (const [index, day] of parsed.data.entries()) {
    const before = current[index];
    const next = storedDay(day);
    const weekday = index + 1;
    await updateDay(tx, weekday, next);
    await recordChange(tx, {
      action: "schedule.updated",
      actor: "owner",
      entityId: String(weekday),
      before: dayValue({ closed: before.closed, opensAt: hhmm(before.opensAt), closesAt: hhmm(before.closesAt) }),
      after: dayValue(next),
    });
  }
  return ok(null);
}

const ruleValues = (rules: AvailabilitySettings["rules"]): Record<string, string> =>
  Object.fromEntries(Object.entries(rules).map(([key, value]) => [key, String(value)]));

export async function saveRules(sessionToken: string | undefined, input: unknown): Promise<Result<null, SettingsError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const parsed = RulesInput.safeParse(input);
  if (!parsed.success) return fail("INVALID_INPUT");

  return withTransaction(async (tx) => {
    await lockSettingsWrites(tx);
    const current = await getAvailabilitySettings(tx);
    if (!current.ok) return current;
    await updateRules(tx, parsed.data);
    await recordChange(tx, {
      action: "rules.updated",
      actor: "owner",
      entityId: "booking_rules",
      before: ruleValues(current.data.rules),
      after: ruleValues(parsed.data),
    });
    return ok(null);
  });
}

export async function saveContact(sessionToken: string | undefined, input: unknown): Promise<Result<null, SettingsError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const parsed = ContactInput.safeParse(input);
  if (!parsed.success) return fail("INVALID_INPUT");

  return withTransaction(async (tx) => {
    await lockSettingsWrites(tx);
    const before = await findContactPhone(tx);
    if (!before) throw new Error("contact row is missing");
    await updateContactPhone(tx, parsed.data.phone);
    await recordChange(tx, { action: "contact.updated", actor: "owner", entityId: "contact", before: { phone: before }, after: { phone: parsed.data.phone } });
    return ok(null);
  });
}
