import "server-only";
import { z } from "zod";
import type { Tx } from "@/db/transaction";
import { recordAudit, recordChange } from "@/modules/audit";
import { requireOwner } from "@/modules/auth";
import { fail, ok, type Result } from "@/shared/result";
import { type ManagedService, type ManageServiceError, type Service, type ServiceError, ServiceInput } from "./contracts";
import {
  deleteService as deleteServiceRow,
  findActive,
  findActiveById,
  findAll,
  findById,
  insertService,
  lockServiceWrites,
  updateService as updateServiceRow,
  withTransaction,
} from "./db/repository";

// Services offered to clients (spec F-1, R-15: only active ones).
export async function listActiveServices(): Promise<Result<Service[], never>> {
  return ok(await findActive());
}

// Read inside the caller's transaction, so a booking always uses the service as stored in the database.
export async function getActiveService(tx: Tx, id: string): Promise<Result<Service, ServiceError>> {
  const service = await findActiveById(tx, id);
  return service ? ok(service) : fail("SERVICE_NOT_FOUND");
}

// --- Managing the catalogue (spec M-7, R-15). Every operation checks the login on the server (Z-2),
// takes the availability lock and writes the audit entry in the same transaction (L-1/AK4).

const ServiceId = z.uuid();

// Audit values are text (AuditEntry); all fields, so a change keeps exactly what differs.
const auditValues = (service: ManagedService): Record<string, string> => ({
  name: service.name,
  description: service.description,
  durationMinutes: String(service.durationMinutes),
  priceCzk: String(service.priceCzk),
  active: String(service.active),
});

export async function listAllServices(sessionToken: string | undefined): Promise<Result<ManagedService[], "NOT_LOGGED_IN">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  return ok(await findAll());
}

export async function createService(sessionToken: string | undefined, input: unknown): Promise<Result<ManagedService, ManageServiceError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const parsed = ServiceInput.safeParse(input);
  if (!parsed.success) return fail("INVALID_INPUT");

  return withTransaction(async (tx) => {
    await lockServiceWrites(tx);
    const created = await insertService(tx, parsed.data);
    await recordAudit(tx, { action: "service.created", actor: "owner", entityId: created.id, before: null, after: auditValues(created) });
    return ok(created);
  });
}

export async function updateService(sessionToken: string | undefined, id: string, input: unknown): Promise<Result<ManagedService, ManageServiceError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!ServiceId.safeParse(id).success) return fail("SERVICE_NOT_FOUND");
  const parsed = ServiceInput.safeParse(input);
  if (!parsed.success) return fail("INVALID_INPUT");

  return withTransaction(async (tx): Promise<Result<ManagedService, ManageServiceError>> => {
    await lockServiceWrites(tx);
    const before = await findById(tx, id);
    if (!before) return fail("SERVICE_NOT_FOUND");
    const after = await updateServiceRow(tx, id, parsed.data);
    await recordChange(tx, { action: "service.updated", actor: "owner", entityId: id, before: auditValues(before), after: auditValues(after) });
    return ok(after);
  });
}

// Deactivate (not offered to clients any more, existing bookings stay) or activate again (spec R-15, M-7/AK4).
export async function setServiceActive(sessionToken: string | undefined, id: string, active: boolean): Promise<Result<ManagedService, ManageServiceError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!ServiceId.safeParse(id).success) return fail("SERVICE_NOT_FOUND");

  return withTransaction(async (tx): Promise<Result<ManagedService, ManageServiceError>> => {
    await lockServiceWrites(tx);
    const before = await findById(tx, id);
    if (!before) return fail("SERVICE_NOT_FOUND");
    const after = await updateServiceRow(tx, id, { active });
    await recordChange(tx, {
      action: active ? "service.activated" : "service.deactivated",
      actor: "owner",
      entityId: id,
      before: auditValues(before),
      after: auditValues(after),
    });
    return ok(after);
  });
}

// Only a service nobody has ever booked can be deleted (spec R-15); otherwise SERVICE_IN_USE (deactivate it).
export async function deleteService(sessionToken: string | undefined, id: string): Promise<Result<null, ManageServiceError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!ServiceId.safeParse(id).success) return fail("SERVICE_NOT_FOUND");

  return withTransaction(async (tx): Promise<Result<null, ManageServiceError>> => {
    await lockServiceWrites(tx);
    const before = await findById(tx, id);
    if (!before) return fail("SERVICE_NOT_FOUND");
    const outcome = await deleteServiceRow(tx, id);
    if (outcome === "in_use") return fail("SERVICE_IN_USE");
    if (outcome === "missing") return fail("SERVICE_NOT_FOUND");
    await recordAudit(tx, { action: "service.deleted", actor: "owner", entityId: id, before: auditValues(before), after: null });
    return ok(null);
  });
}
