CREATE TABLE "blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	CONSTRAINT "blocks_ends_after_start" CHECK ("blocks"."ends_at" > "blocks"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "booking_rules" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"travel_pause_minutes" integer NOT NULL,
	"home_pause_minutes" integer NOT NULL,
	"slot_interval_minutes" integer NOT NULL,
	"cutoff_hour" smallint NOT NULL,
	"max_days_ahead" integer NOT NULL,
	CONSTRAINT "booking_rules_single_row" CHECK ("booking_rules"."id" = 1),
	CONSTRAINT "booking_rules_pauses_not_negative" CHECK ("booking_rules"."travel_pause_minutes" >= 0 and "booking_rules"."home_pause_minutes" >= 0),
	CONSTRAINT "booking_rules_interval_positive" CHECK ("booking_rules"."slot_interval_minutes" > 0),
	CONSTRAINT "booking_rules_cutoff_hour" CHECK ("booking_rules"."cutoff_hour" between 0 and 23),
	CONSTRAINT "booking_rules_max_days_positive" CHECK ("booking_rules"."max_days_ahead" > 0)
);
--> statement-breakpoint
CREATE TABLE "weekly_schedule" (
	"weekday" smallint PRIMARY KEY NOT NULL,
	"opens_at" time,
	"closes_at" time,
	CONSTRAINT "weekly_schedule_weekday_iso" CHECK ("weekly_schedule"."weekday" between 1 and 7),
	CONSTRAINT "weekly_schedule_open_or_closed" CHECK (("weekly_schedule"."opens_at" is null and "weekly_schedule"."closes_at" is null) or ("weekly_schedule"."opens_at" < "weekly_schedule"."closes_at"))
);

--> statement-breakpoint
-- Default values until the owner edits them in the app (phase 4). Fictional demo schedule (spec: data are made up):
-- Monday to Friday 9:00–17:00, weekend closed. Rule defaults from spec R-02, R-03, R-05.
INSERT INTO "weekly_schedule" ("weekday", "opens_at", "closes_at") VALUES
  (1, '09:00', '17:00'), (2, '09:00', '17:00'), (3, '09:00', '17:00'), (4, '09:00', '17:00'), (5, '09:00', '17:00'),
  (6, NULL, NULL), (7, NULL, NULL);
--> statement-breakpoint
INSERT INTO "booking_rules" ("id", "travel_pause_minutes", "home_pause_minutes", "slot_interval_minutes", "cutoff_hour", "max_days_ahead")
VALUES (1, 30, 0, 30, 18, 90);
