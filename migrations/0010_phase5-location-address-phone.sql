ALTER TABLE "bookings" DROP CONSTRAINT "bookings_location_known";--> statement-breakpoint
ALTER TABLE "bookings" ALTER COLUMN "location" SET DEFAULT 'studio';--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "customer_address" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "note" text;--> statement-breakpoint
-- Plan phase 5, T1: at_home read as "at the client's home"; the new names say what they mean. A former at_client
-- booking has no address, so the address check below refuses it and the whole migration rolls back; setup-deployed
-- stops before that with a clear message (the old app version would treat client_home as a studio booking).
UPDATE "bookings" SET "location" = CASE "location" WHEN 'at_home' THEN 'studio' WHEN 'at_client' THEN 'client_home' ELSE "location" END;--> statement-breakpoint
-- Plan phase 5, T2: every valid old phone becomes "777 123 456", so the limit per phone (R-06/AK2) counts it.
-- A phone outside the Czech format stays as it is and the phone check below refuses the migration.
UPDATE "bookings" SET "customer_phone" = regexp_replace(right(regexp_replace("customer_phone", '[^0-9]', '', 'g'), 9), '^([0-9]{3})([0-9]{3})([0-9]{3})$', '\1 \2 \3')
  WHERE "customer_phone" ~ '^([+]420 ?)?[1-9][0-9]{2} ?[0-9]{3} ?[0-9]{3}$';--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_name_text" CHECK (char_length("bookings"."customer_name") between 1 and 100 and "bookings"."customer_name" !~ '^[[:space:]]|[[:space:]]$');--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_phone_format" CHECK ("bookings"."customer_phone" ~ '^[1-9][0-9]{2} [0-9]{3} [0-9]{3}$');--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_address_by_location" CHECK (("bookings"."location" = 'studio' and "bookings"."customer_address" is null) or ("bookings"."location" = 'client_home' and "bookings"."customer_address" is not null and char_length("bookings"."customer_address") between 5 and 200 and "bookings"."customer_address" !~ '^[[:space:]]|[[:space:]]$'));--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_note_text" CHECK ("bookings"."note" is null or (char_length("bookings"."note") between 1 and 500 and "bookings"."note" !~ '^[[:space:]]|[[:space:]]$'));--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_location_known" CHECK ("bookings"."location" in ('studio', 'client_home'));