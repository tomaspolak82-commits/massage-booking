import { z } from "zod";

// Audit log entries (spec L-1). Stored as codes and values; the Czech wording is made by src/app (M-9).
// A closed list (plan phase 6, T7): the database refuses any other action, and every action needs its text (M-9/AK1).
export const AUDIT_ACTIONS = [
  "booking.created",
  "booking.confirmed",
  "booking.cancelled",
  "booking.updated",
  "booking.deleted",
  "service.created",
  "service.updated",
  "service.deactivated",
  "service.activated",
  "service.deleted",
  "schedule.updated",
  "rules.updated",
  "contact.updated",
  "block.created",
  "block.removed",
  "booking.client_assigned",
  "client.created",
  "client.updated",
  "note.created",
  "note.updated",
  "note.deleted",
  // A client without bookings deleted with all notes (spec M-6/AK8, plan phase 9): only the count of notes.
  "client.deleted",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
type AuditActor = "client" | "owner";

export type AuditEntry = {
  action: AuditAction;
  actor: AuditActor;
  entityId: string;
  before: Record<string, string> | null;
  after: Record<string, string> | null;
};

// One page of the owner's list (L-3/AK1): 50 entries, newest first.
export const AUDIT_PAGE_SIZE = 50;

// Filters of the list (L-3/AK1): Prague days from and to (both included), the action, the booking. Empty = any.
export const AuditFilter = z.object({
  from: z.union([z.iso.date(), z.literal("")]).optional(),
  to: z.union([z.iso.date(), z.literal("")]).optional(),
  action: z.union([z.enum(AUDIT_ACTIONS), z.literal("")]).optional(),
  entityId: z.string().trim().max(100).optional(),
  // Entries of any of these things (L-3/AK2): src/app sends a client and the bookings assigned to it now; the audit
  // knows nothing of clients. Missing = any; an empty list finds nothing.
  entityIds: z.array(z.uuid()).max(10_000).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export type StoredAuditEntry = AuditEntry & { id: number; occurredAt: Date };

export type AuditPage = { entries: StoredAuditEntry[]; page: number; hasNext: boolean };

export type AuditListError = "NOT_LOGGED_IN" | "INVALID_INPUT";
