ALTER TABLE "services" DROP CONSTRAINT "services_duration_positive";--> statement-breakpoint
ALTER TABLE "services" DROP CONSTRAINT "services_price_not_negative";--> statement-breakpoint
ALTER TABLE "booking_rules" DROP CONSTRAINT "booking_rules_pauses_not_negative";--> statement-breakpoint
ALTER TABLE "booking_rules" DROP CONSTRAINT "booking_rules_interval_positive";--> statement-breakpoint
ALTER TABLE "booking_rules" DROP CONSTRAINT "booking_rules_max_days_positive";--> statement-breakpoint
ALTER TABLE "weekly_schedule" DROP CONSTRAINT "weekly_schedule_open_or_closed";--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_name_text" CHECK (char_length("services"."name") between 1 and 80 and "services"."name" !~ '^[[:space:]]|[[:space:]]$');--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_description_text" CHECK (char_length("services"."description") between 1 and 500 and "services"."description" !~ '^[[:space:]]|[[:space:]]$');--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_duration_range" CHECK ("services"."duration_minutes" between 15 and 240 and "services"."duration_minutes" % 5 = 0);--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_price_range" CHECK ("services"."price_czk" between 0 and 20000);--> statement-breakpoint
ALTER TABLE "booking_rules" ADD CONSTRAINT "booking_rules_pauses_range" CHECK ("booking_rules"."travel_pause_minutes" between 0 and 60 and "booking_rules"."home_pause_minutes" between 0 and 60);--> statement-breakpoint
ALTER TABLE "booking_rules" ADD CONSTRAINT "booking_rules_interval_allowed" CHECK ("booking_rules"."slot_interval_minutes" in (10, 15, 20, 30, 60));--> statement-breakpoint
ALTER TABLE "booking_rules" ADD CONSTRAINT "booking_rules_max_days_range" CHECK ("booking_rules"."max_days_ahead" between 1 and 365);--> statement-breakpoint
ALTER TABLE "weekly_schedule" ADD CONSTRAINT "weekly_schedule_five_minute_step" CHECK (extract(epoch from "weekly_schedule"."opens_at") % 300 = 0 and extract(epoch from "weekly_schedule"."closes_at") % 300 = 0);--> statement-breakpoint
ALTER TABLE "weekly_schedule" ADD CONSTRAINT "weekly_schedule_open_or_closed" CHECK (("weekly_schedule"."opens_at" is null and "weekly_schedule"."closes_at" is null) or ("weekly_schedule"."opens_at" is not null and "weekly_schedule"."closes_at" is not null and "weekly_schedule"."opens_at" < "weekly_schedule"."closes_at"));