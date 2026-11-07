-- Snapshot of the service in each booking (spec R-13, plan phase 4, T8). Added before services can be edited,
-- so existing bookings get the values they were made with: until this migration services were set only by migrations.
ALTER TABLE "bookings" ADD COLUMN "service_name" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "service_duration_minutes" integer;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "service_price_czk" integer;--> statement-breakpoint
UPDATE "bookings" SET
  "service_name" = "services"."name",
  "service_duration_minutes" = "services"."duration_minutes",
  "service_price_czk" = "services"."price_czk"
FROM "services" WHERE "services"."id" = "bookings"."service_id";--> statement-breakpoint
-- A booking whose length differs from its service means the data do not match; stop instead of filling it in silently.
-- The whole migration run is one transaction, so nothing changes (Codex review of the phase 4 plan).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "bookings"
    WHERE "ends_at" - "starts_at" <> make_interval(mins => "service_duration_minutes")
  ) THEN
    RAISE EXCEPTION 'bookings whose length differs from their service' USING ERRCODE = '23514', CONSTRAINT = 'bookings_snapshot_duration';
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "bookings" ALTER COLUMN "service_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ALTER COLUMN "service_duration_minutes" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ALTER COLUMN "service_price_czk" SET NOT NULL;
