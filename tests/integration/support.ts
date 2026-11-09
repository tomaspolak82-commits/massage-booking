// Helpers shared by tests/integration/*.test.ts (rules S-10 and A-21, docs/architecture.md).
// Only Node.js built-ins and altcha/lib may be imported here; only integration tests may import this file.
import { randomInt, randomUUID } from "node:crypto";
import { createChallenge, pbkdf2, solveChallenge } from "altcha/lib";

const { deriveKey } = pbkdf2;

// A random Czech mobile number (9 digits starting with 7). The limit per phone (R-06) would refuse a third booking
// of one number, so every booking takes a new one. Two equal numbers are unlikely, not impossible.
export const randomPhone = () => String(randomInt(700_000_000, 800_000_000));

// A solved ALTCHA challenge and its own client address for one booking (R-18). Signed with the test key and cost 1
// so the tests stay fast; the server checks it like any other.
export async function bookingGuard() {
  const key = process.env.ALTCHA_HMAC_KEY;
  if (!key) throw new Error("ALTCHA_HMAC_KEY is not set (vitest.config.mts sets the test key).");
  const challenge = await createChallenge({
    algorithm: "PBKDF2/SHA-256",
    cost: 1,
    deriveKey,
    expiresAt: new Date(Date.now() + 600_000),
    hmacSignatureSecret: key,
  });
  const solution = await solveChallenge({ challenge, deriveKey });
  return { altcha: Buffer.from(JSON.stringify({ challenge, solution })).toString("base64"), clientKey: `test-${randomUUID()}` };
}
