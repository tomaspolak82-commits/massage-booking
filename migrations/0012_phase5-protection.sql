CREATE TABLE "booking_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_key" text NOT NULL,
	"saved_at" timestamp with time zone NOT NULL,
	CONSTRAINT "booking_submissions_client_key_length" CHECK (char_length("booking_submissions"."client_key") between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "altcha_used_challenges" (
	"challenge_id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "booking_submissions_client_key_saved_at" ON "booking_submissions" USING btree ("client_key","saved_at");