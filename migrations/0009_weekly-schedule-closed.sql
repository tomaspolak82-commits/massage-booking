ALTER TABLE "weekly_schedule" DROP CONSTRAINT "weekly_schedule_open_or_closed";--> statement-breakpoint
ALTER TABLE "weekly_schedule" ADD COLUMN "closed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Until now a day without times was closed (constraint of migration 0006); the flag takes over that meaning.
UPDATE "weekly_schedule" SET "closed" = ("opens_at" is null);--> statement-breakpoint
ALTER TABLE "weekly_schedule" ADD CONSTRAINT "weekly_schedule_open_or_closed" CHECK (("weekly_schedule"."opens_at" is null and "weekly_schedule"."closes_at" is null and "weekly_schedule"."closed") or ("weekly_schedule"."opens_at" is not null and "weekly_schedule"."closes_at" is not null and "weekly_schedule"."opens_at" < "weekly_schedule"."closes_at"));
