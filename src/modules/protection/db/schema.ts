import { sql } from "drizzle-orm";
import { check, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Owned by the protection module (spec R-18; plan phase 5, T6). Vercel keeps no memory between requests,
// so both lists live in the database. Old rows are deleted by the next booking (repository.ts, forgetOld).

// ALTCHA solutions that saved a booking, by the challenge's signed random nonce, until the challenge expires.
// The primary key means one solution saves at most one booking, also when sent twice at once (R-18/AK2).
export const usedChallenges = pgTable("altcha_used_challenges", {
  challengeId: text("challenge_id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// Bookings saved per IP address within the last hour (R-18/AK3). The IP is personal data: kept one hour only,
// like the login attempts (docs/decisions.md 2026-11-08).
export const bookingSubmissions = pgTable(
  "booking_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientKey: text("client_key").notNull(),
    savedAt: timestamp("saved_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("booking_submissions_client_key_saved_at").on(table.clientKey, table.savedAt),
    check("booking_submissions_client_key_length", sql`char_length(${table.clientKey}) between 1 and 100`),
  ],
);
