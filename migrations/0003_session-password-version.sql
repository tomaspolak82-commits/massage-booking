-- Existing sessions have no password version: sign them out once (the owner logs in again).
DELETE FROM "sessions";
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "password_set_at" timestamp with time zone NOT NULL;