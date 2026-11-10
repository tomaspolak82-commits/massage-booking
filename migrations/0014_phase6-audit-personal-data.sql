-- Audit entries of bookings hold no personal data of the client (spec L-1, M-11/AK2, plan phase 6, question 82).
-- Older entries (booking.created up to phase 5) kept the client's name: removed here, under the migration owner;
-- the application role still may not change the audit log. `jsonb - text[]` drops the keys (docs/decisions.md).
UPDATE "audit_log" SET "before" = "before" - array['customerName', 'customerPhone', 'customerAddress', 'note'], "after" = "after" - array['customerName', 'customerPhone', 'customerAddress', 'note'] WHERE "action" like 'booking.%';--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_booking_without_personal_data" CHECK ("audit_log"."action" not like 'booking.%' or not (coalesce("audit_log"."before", '{}'::jsonb) ?| array['customerName', 'customerPhone', 'customerAddress', 'note'] or coalesce("audit_log"."after", '{}'::jsonb) ?| array['customerName', 'customerPhone', 'customerAddress', 'note']));
