import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, pgTable, smallint, text, timestamp } from "drizzle-orm/pg-core";

// Owned by the auth module (spec Z-1).
// The only owner account: the check makes a second row impossible.
export const owner = pgTable(
  "owner",
  {
    id: smallint("id").primaryKey().default(1),
    passwordHash: text("password_hash").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check("owner_single_row", sql`${table.id} = 1`)],
);

// Only the SHA-256 of the session token is stored; the token itself lives only in the owner's cookie.
// password_set_at copies owner.updated_at at login; a session is valid only while they match, so a login
// racing with a password change cannot outlive it (spec Z-1/AK6, Codex review 2026-11-07).
export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  passwordSetAt: timestamp("password_set_at", { withTimezone: true }).notNull(),
});

// Login attempts of the last 15 minutes (older rows are deleted). client_key is the visitor's IP address.
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
    clientKey: text("client_key").notNull(),
    succeeded: boolean("succeeded").notNull().default(false),
  },
  (table) => [index("login_attempts_attempted_at_idx").on(table.attemptedAt)],
);
