-- Audit list (spec M-9, L-3/AK1, plan phase 6, T7 and T8): indexes by date, by action and date, and by booking;
-- the closed list of actions of src/modules/audit/contracts.ts (every action has its Czech text).
CREATE INDEX "audit_log_occurred_at_idx" ON "audit_log" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "audit_log_action_occurred_at_idx" ON "audit_log" USING btree ("action","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_log_entity_id_idx" ON "audit_log" USING btree ("entity_id");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_action_known" CHECK ("audit_log"."action" in ('booking.created', 'booking.confirmed', 'booking.cancelled', 'booking.updated', 'booking.deleted', 'service.created', 'service.updated', 'service.deactivated', 'service.activated', 'service.deleted', 'schedule.updated', 'rules.updated', 'contact.updated', 'block.created', 'block.removed'));