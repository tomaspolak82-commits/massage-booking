// Rules of the protection against robots (spec R-18; plan phase 5, T6; docs/decisions.md 2026-11-08).

// How long one ALTCHA challenge is valid. The widget asks for it only when the form is sent (auto: onsubmit),
// so a slow client never runs out of it; the table of used solutions keeps a row at most this long.
export const CHALLENGE_LIFETIME_MS = 10 * 60_000;

// R-18/AK3: one IP address may save at most this many bookings within the window.
export const IP_LIMIT = 10;
export const IP_WINDOW_MS = 60 * 60_000;

// The library accepts a challenge without expiry forever (docs/decisions.md). A signed challenge comes from us,
// so a missing or too distant expiry means a bug or a stolen key: refuse it.
export function expiryAcceptable(expiresAtSeconds: number, nowMs: number): boolean {
  const expiresAtMs = expiresAtSeconds * 1000;
  return expiresAtMs > nowMs && expiresAtMs - nowMs <= CHALLENGE_LIFETIME_MS;
}

export function ipLimitReached(savedInWindow: number): boolean {
  return savedInWindow >= IP_LIMIT;
}

// The HMAC key must be long enough to resist guessing (at least 32 bytes as 64 hex characters).
export const MIN_KEY_LENGTH = 64;
