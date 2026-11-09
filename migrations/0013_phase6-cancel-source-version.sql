ALTER TABLE "bookings" ADD COLUMN "cancelled_by" text;--> statement-breakpoint
-- Only the owner could cancel so far (R-10); the reason was not recorded (plan phase 6, question 74).
UPDATE "bookings" SET "cancelled_by" = 'owner' WHERE "status" = 'cancelled';--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "source" text DEFAULT 'web' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_cancelled_by_known" CHECK ("bookings"."cancelled_by" in ('client', 'owner'));--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_cancelled_by_with_status" CHECK (("bookings"."status" = 'cancelled') = ("bookings"."cancelled_by" is not null));--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_source_known" CHECK ("bookings"."source" in ('web', 'owner'));--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_version_positive" CHECK ("bookings"."version" >= 1);