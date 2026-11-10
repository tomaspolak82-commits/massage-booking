CREATE TABLE "client_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"note_date" date NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "client_notes_text" CHECK (char_length("client_notes"."text") between 1 and 2000 and "client_notes"."text" !~ '^[[:space:]]|[[:space:]]$'),
	CONSTRAINT "client_notes_version_positive" CHECK ("client_notes"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"address" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "clients_name_text" CHECK (char_length("clients"."name") between 1 and 100 and "clients"."name" !~ '^[[:space:]]|[[:space:]]$'),
	CONSTRAINT "clients_phone_format" CHECK ("clients"."phone" ~ '^[1-9][0-9]{2} [0-9]{3} [0-9]{3}$'),
	CONSTRAINT "clients_address_text" CHECK ("clients"."address" is null or (char_length("clients"."address") between 5 and 200 and "clients"."address" !~ '^[[:space:]]|[[:space:]]$')),
	CONSTRAINT "clients_version_positive" CHECK ("clients"."version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "audit_log" DROP CONSTRAINT "audit_log_action_known";--> statement-breakpoint
ALTER TABLE "audit_log" DROP CONSTRAINT "audit_log_booking_values_known";--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "client_id" uuid;--> statement-breakpoint
ALTER TABLE "client_notes" ADD CONSTRAINT "client_notes_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_notes_client_id_idx" ON "client_notes" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "clients_phone_idx" ON "clients" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "bookings_client_id_idx" ON "bookings" USING btree ("client_id");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_client_values_known" CHECK (not ("audit_log"."action" like 'client.%' or "audit_log"."action" like 'note.%') or ((coalesce(jsonb_typeof("audit_log"."before"), 'object') = 'object' and (coalesce("audit_log"."before", '{}'::jsonb) - array['noteId', 'noteDate', 'changed']) = '{}'::jsonb and not jsonb_path_exists(coalesce("audit_log"."before", '{}'::jsonb), '$.* ? (@.type() != "string")')) and (coalesce(jsonb_typeof("audit_log"."after"), 'object') = 'object' and (coalesce("audit_log"."after", '{}'::jsonb) - array['noteId', 'noteDate', 'changed']) = '{}'::jsonb and not jsonb_path_exists(coalesce("audit_log"."after", '{}'::jsonb), '$.* ? (@.type() != "string")')) and "audit_log"."before" -> 'changed' is null and coalesce("audit_log"."after" ->> 'changed' ~ '^(name|phone|address|text)(,(name|phone|address|text))*$', true)));--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_action_known" CHECK ("audit_log"."action" in ('booking.created', 'booking.confirmed', 'booking.cancelled', 'booking.updated', 'booking.deleted', 'service.created', 'service.updated', 'service.deactivated', 'service.activated', 'service.deleted', 'schedule.updated', 'rules.updated', 'contact.updated', 'block.created', 'block.removed', 'booking.client_assigned', 'client.created', 'client.updated', 'note.created', 'note.updated', 'note.deleted'));--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_booking_values_known" CHECK ("audit_log"."action" not like 'booking.%' or ((coalesce(jsonb_typeof("audit_log"."before"), 'object') = 'object' and (coalesce("audit_log"."before", '{}'::jsonb) - array['status', 'serviceId', 'startsAt', 'location', 'source', 'cancelledBy', 'serviceName', 'serviceDurationMinutes', 'servicePriceCzk', 'changedPersonal', 'clientId']) = '{}'::jsonb and not jsonb_path_exists(coalesce("audit_log"."before", '{}'::jsonb), '$.* ? (@.type() != "string")')) and (coalesce(jsonb_typeof("audit_log"."after"), 'object') = 'object' and (coalesce("audit_log"."after", '{}'::jsonb) - array['status', 'serviceId', 'startsAt', 'location', 'source', 'cancelledBy', 'serviceName', 'serviceDurationMinutes', 'servicePriceCzk', 'changedPersonal', 'clientId']) = '{}'::jsonb and not jsonb_path_exists(coalesce("audit_log"."after", '{}'::jsonb), '$.* ? (@.type() != "string")')) and "audit_log"."before" -> 'changedPersonal' is null and coalesce("audit_log"."after" ->> 'changedPersonal' ~ '^(customerName|customerPhone|customerAddress|note)(,(customerName|customerPhone|customerAddress|note))*$', true)));--> statement-breakpoint
-- Foreign key between modules: a booking points to a client of the card file (spec M-6, plan phase 7, T1).
-- Kept out of the Drizzle schema so bookings/db/schema.ts does not import the clients table (rule A-3).
-- Clients are never deleted (M-6/AK3); a deleted booking (M-11) only drops its own link.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "clients"("id");--> statement-breakpoint
-- Names of clients compared without case and accents ("Nováková" = "novakova"), owned by the clients module
-- (plan phase 7, T2; docs/decisions.md 2026-11-10). Nondeterministic collations exist only with ICU.
CREATE COLLATION "clients_name_match" (provider = icu, deterministic = false, locale = 'und-u-ks-level1');
