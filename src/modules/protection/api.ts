import "server-only";
import { createChallenge, pbkdf2, verifySolution } from "altcha/lib";
import type { Tx } from "@/db/transaction";
import { fail, ok, type Result } from "@/shared/result";
import { AltchaPayload, type ProtectionError, type VerifiedSolution } from "./contracts";
import { addSaved, countSavedSince, forgetOld, markUsed } from "./db/repository";
import { CHALLENGE_LIFETIME_MS, expiryAcceptable, IP_WINDOW_MS, ipLimitReached, MIN_KEY_LENGTH } from "./domain/rules";

const { deriveKey } = pbkdf2;

// Protection of the booking form against robots (spec R-18; plan phase 5, T6 and T7; docs/decisions.md 2026-11-08).
// ALTCHA's own checks run on the server's real clock (the library compares expiry with Date.now()); the hour of the
// IP limit uses the booking's clock, so it is the same moment the booking is checked against.

const ALGORITHM = "PBKDF2/SHA-256";
// Proof-of-work cost; tuned in step 8 by measuring a slowed-down browser (plan phase 5, risks).
const COST = 5_000;
const MAX_PAYLOAD_LENGTH = 4_096;

// The only place that reads ALTCHA_HMAC_KEY (rule P-3). Too short or missing: protection is off, bookings refused.
function hmacKey(): string | undefined {
  const key = process.env.ALTCHA_HMAC_KEY;
  return key !== undefined && key.length >= MIN_KEY_LENGTH ? key : undefined;
}

// A new signed challenge for the widget; it asks for one only when the form is being sent.
export async function issueChallenge(): Promise<Result<unknown, "PROTECTION_UNAVAILABLE">> {
  const key = hmacKey();
  if (!key) return fail("PROTECTION_UNAVAILABLE");
  const challenge = await createChallenge({
    algorithm: ALGORITHM,
    cost: COST,
    deriveKey,
    expiresAt: new Date(Date.now() + CHALLENGE_LIFETIME_MS),
    hmacSignatureSecret: key,
  });
  return ok(challenge);
}

function decode(payload: unknown): unknown {
  if (typeof payload !== "string" || payload.length === 0 || payload.length > MAX_PAYLOAD_LENGTH) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64").toString("utf8"));
  } catch {
    return null;
  }
}

// Signature, expiry and proof of work of the solution the form sent (R-18/AK1). Needs no database, so the caller
// runs it before taking the booking lock; whether the solution was used already is checked under the lock.
export async function checkSolution(payload: unknown): Promise<Result<VerifiedSolution, ProtectionError>> {
  const key = hmacKey();
  if (!key) return fail("PROTECTION_UNAVAILABLE");
  const parsed = AltchaPayload.safeParse(decode(payload));
  if (!parsed.success) return fail("BOT_CHECK_FAILED");
  const { challenge, solution } = parsed.data;
  if (!expiryAcceptable(challenge.parameters.expiresAt, Date.now())) return fail("BOT_CHECK_FAILED");
  const result = await verifySolution({
    challenge,
    solution,
    deriveKey,
    hmacSignatureSecret: key,
  });
  if (!result.verified) return fail("BOT_CHECK_FAILED");
  return ok({ challengeId: challenge.parameters.nonce, expiresAt: new Date(challenge.parameters.expiresAt * 1000) });
}

// Under the booking lock: the solution is spent and the address has room for one more booking (R-18).
// Every submission that gets this far spends its solution, also one the booking rules refuse afterwards: each new
// submission needs a new proof of work, so one solution cannot be used to try taken times or phones (R-18/AK3,
// question 66). The transaction commits a refused booking too, so the spent solution stays spent; only an error
// (an outage) rolls it back together with everything else.
export async function admitSubmission(tx: Tx, solution: VerifiedSolution, clientKey: string, now: Date): Promise<Result<null, ProtectionError>> {
  // Checked again under the lock, on the real clock like the library: the solution may have expired while this
  // submission waited, and another booking may have removed its "used" row as expired meanwhile (Codex 2026-11-09).
  if (solution.expiresAt.getTime() <= Date.now()) return fail("BOT_CHECK_FAILED");
  if (!(await markUsed(tx, solution.challengeId, solution.expiresAt))) return fail("BOT_CHECK_USED");
  const saved = await countSavedSince(tx, clientKey, new Date(now.getTime() - IP_WINDOW_MS));
  if (ipLimitReached(saved)) return fail("IP_LIMIT");
  return ok(null);
}

// In the same transaction as the saved booking: it counts for the address (only saved bookings count, R-18/AK3).
export async function recordSubmission(tx: Tx, clientKey: string, now: Date): Promise<void> {
  await addSaved(tx, clientKey, now);
  await forgetOld(tx, new Date(), new Date(now.getTime() - IP_WINDOW_MS));
}
