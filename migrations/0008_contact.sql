CREATE TABLE "contact" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"phone" text NOT NULL,
	CONSTRAINT "contact_single_row" CHECK ("contact"."id" = 1),
	CONSTRAINT "contact_phone_format" CHECK ("contact"."phone" ~ '^([+]420 ?)?[1-9][0-9]{2} ?[0-9]{3} ?[0-9]{3}$')
);
--> statement-breakpoint
-- Fictional contact (spec: data are made up); until phase 4 it was a fixed text in src/texts/cs.ts.
INSERT INTO "contact" ("id", "phone") VALUES (1, '+420 123 456 789');
