ALTER TABLE "bookings" ADD COLUMN "location" text DEFAULT 'at_home' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_location_known" CHECK ("bookings"."location" in ('at_home', 'at_client'));--> statement-breakpoint
-- R-01/AK6: two bookings that are not cancelled never overlap, even when a write bypasses the application.
-- Half-open ranges [start, end): a booking ending at 10:00 and the next starting at 10:00 do not overlap (R-01/AK5).
-- No btree_gist needed for a single range column (docs/decisions.md, 2026-11-07).
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap"
  EXCLUDE USING gist (tstzrange("starts_at", "ends_at", '[)') WITH &&) WHERE ("status" <> 'cancelled');
