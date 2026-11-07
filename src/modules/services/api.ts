import "server-only";
import type { Tx } from "@/db/transaction";
import { fail, ok, type Result } from "@/shared/result";
import type { Service, ServiceError } from "./contracts";
import { findActive, findActiveById } from "./db/repository";

// Services offered to clients (spec F-1). Managing services is phase 4 (M-7).
export async function listActiveServices(): Promise<Result<Service[], never>> {
  return ok(await findActive());
}

// Read inside the caller's transaction, so a booking always uses the service as stored in the database.
export async function getActiveService(tx: Tx, id: string): Promise<Result<Service, ServiceError>> {
  const service = await findActiveById(tx, id);
  return service ? ok(service) : fail("SERVICE_NOT_FOUND");
}
