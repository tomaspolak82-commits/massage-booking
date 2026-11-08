import { describe, expect, test } from "vitest";
import { CHALLENGE_LIFETIME_MS, expiryAcceptable, IP_LIMIT, ipLimitReached } from "./rules";

const NOW = 1_800_000_000_000;
const seconds = (ms: number) => ms / 1000;

describe("R-18/AK1 expiry of an ALTCHA challenge", () => {
  test.each([
    ["expires in 10 minutes", NOW + CHALLENGE_LIFETIME_MS, true],
    ["expires in 1 second", NOW + 1000, true],
    ["expired 1 second ago", NOW - 1000, false],
    ["expires right now", NOW, false],
    ["expires in 10 minutes and 1 second", NOW + CHALLENGE_LIFETIME_MS + 1000, false],
    ["expires in a year", NOW + 365 * 86_400_000, false],
  ])("R-18/AK1 a challenge that %s is accepted: %s", (_, expiresAtMs, accepted) => {
    expect(expiryAcceptable(seconds(expiresAtMs), NOW)).toBe(accepted);
  });
});

describe("R-18/AK3 limit of saved bookings per IP address", () => {
  test("R-18/AK3 the limit is 10 per hour: 9 saved leave room for one more, 10 do not", () => {
    expect(IP_LIMIT).toBe(10);
    expect(ipLimitReached(9)).toBe(false);
    expect(ipLimitReached(10)).toBe(true);
    expect(ipLimitReached(0)).toBe(false);
  });
});
