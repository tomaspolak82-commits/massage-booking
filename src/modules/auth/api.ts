import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { fail, ok, type Result } from "@/shared/result";
import { type LoginError, type NewSession, PASSWORD_MAX_LENGTH, type SessionError } from "./contracts";
import {
  countRecentFailures,
  deleteSession,
  findPasswordHash,
  insertSession,
  isValidSession,
  markSucceeded,
  recordAttempt,
} from "./db/repository";
import { isLocked } from "./domain/login-limit";

// Stored format, written by scripts/owner-set-password.mjs: scrypt$N$r$p$<salt base64>$<hash base64>.
// Parameters: OWASP Password Storage Cheat Sheet minimum (N=2^17, r=8, p=1); Node needs maxmem above 128 MiB.
const MAXMEM = 192 * 1024 * 1024;

function scryptAsync(password: string, salt: Buffer, length: number, params: { N: number; r: number; p: number }) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, length, { ...params, maxmem: MAXMEM }, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, n, r, p, salt, hash] = stored.split("$");
  if (algorithm !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const params = { N: Number(n), r: Number(r), p: Number(p) };
  const actual = await scryptAsync(password, Buffer.from(salt, "base64"), expected.length, params);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

// clientKey: the visitor's IP address as set by the hosting (Vercel overwrites x-forwarded-for).
export async function login(password: string, clientKey: string): Promise<Result<NewSession, LoginError>> {
  const attemptId = await recordAttempt(clientKey);
  if (isLocked(await countRecentFailures(clientKey))) return fail("LOGIN_LOCKED");

  const stored = await findPasswordHash();
  // Counted in characters like scripts/owner-set-password.mjs, not in UTF-16 units (Codex review 2026-11-07).
  if (!stored || [...password].length > PASSWORD_MAX_LENGTH || !(await verifyPassword(password, stored))) {
    return fail("LOGIN_FAILED");
  }
  const token = randomBytes(32).toString("base64url");
  // undefined: the password changed while this login was checking the old one (spec Z-1/AK6).
  const expiresAt = await insertSession(hashToken(token), stored);
  if (!expiresAt) return fail("LOGIN_FAILED");
  await markSucceeded(attemptId);
  return ok({ token, expiresAt });
}

// Every owner operation calls this on the server (spec Z-2); a hidden button is never the protection.
export async function requireOwner(token: string | undefined): Promise<Result<null, SessionError>> {
  if (!token || !(await isValidSession(hashToken(token)))) return fail("NOT_LOGGED_IN");
  return ok(null);
}

export async function logout(token: string | undefined): Promise<Result<null, never>> {
  if (token) await deleteSession(hashToken(token));
  return ok(null);
}
