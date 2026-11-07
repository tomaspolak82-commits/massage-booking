// Audit log entries (spec L-1). Stored as codes and values; the Czech wording is made by src/app (M-9, phase 6).
type AuditAction = "booking.created" | "booking.confirmed";
type AuditActor = "client" | "owner";

export type AuditEntry = {
  action: AuditAction;
  actor: AuditActor;
  entityId: string;
  before: Record<string, string> | null;
  after: Record<string, string> | null;
};
