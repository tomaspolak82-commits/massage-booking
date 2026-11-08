import { z } from "zod";

// Protection module: what other parts of the app may see (docs/architecture.md, "Tvar modulu"; plan phase 5, T6).

// What can stop a web booking before its rules are even checked (spec R-18).
export type ProtectionError =
  | "BOT_CHECK_FAILED" // no ALTCHA solution, or a wrong, forged or expired one (R-18/AK1)
  | "BOT_CHECK_USED" // this solution already saved a booking (R-18/AK1, R-18/AK2)
  | "IP_LIMIT" // this IP address saved the most bookings allowed in the last hour (R-18/AK3)
  | "PROTECTION_UNAVAILABLE"; // the server has no usable ALTCHA key: refuse rather than let robots in

// An ALTCHA solution that passed the signature, expiry and proof-of-work checks; not yet known to be unused.
export type VerifiedSolution = { challengeId: string; expiresAt: Date };

// The payload the ALTCHA widget sends: base64 of JSON { challenge, solution } (docs/decisions.md, ALTCHA widget).
// Only the shape is checked here; the signature covers every challenge parameter (verified in api.ts).
export const AltchaPayload = z.object({
  challenge: z.object({
    // Loose: parameters the library adds later still count for the signature, which covers them all.
    parameters: z.looseObject({
      algorithm: z.literal("PBKDF2/SHA-256"),
      nonce: z.string().regex(/^[0-9a-f]{8,128}$/),
      salt: z.string().max(256),
      cost: z.number().int().positive(),
      keyLength: z.number().int().positive(),
      keyPrefix: z.string().max(256),
      expiresAt: z.number().int().positive(),
    }),
    signature: z.string().min(1).max(256),
  }),
  solution: z.object({ counter: z.number().int().nonnegative(), derivedKey: z.string().max(1024) }),
});
