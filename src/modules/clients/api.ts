import "server-only";
import { z } from "zod";
import type { Tx } from "@/db/transaction";
import { recordAudit } from "@/modules/audit";
import { requireOwner } from "@/modules/auth";
import { fail, ok, type Result } from "@/shared/result";
import type { ClientChoices, ClientError, NewClient } from "./contracts";
import { exists, findAll, findMatching, findMatchingIn, insertClient } from "./db/repository";

const ClientId = z.uuid();

// What the owner chooses from when confirming the given bookings (spec M-6/AK1): all clients and, per booking,
// the cards with the same phone or name. Only suggestions; the owner always decides (M-6/AK2).
export async function clientChoices(
  sessionToken: string | undefined,
  people: { name: string; phone: string }[],
): Promise<Result<ClientChoices, "NOT_LOGGED_IN">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  const all = await findAll();
  const suggested: string[][] = people.map(() => []);
  for (const match of await findMatching(people)) suggested[match.n - 1].push(match.id);
  return ok({ clients: all, suggested });
}

// --- For api.ts of bookings only (docs/architecture.md, "Kartotéka"): called in the booking's transaction under
// the availability lock, so the card and the booking are saved together or not at all.

// A new card from the booking's contacts; the audit entry names the client by ID only (L-1, M-6/AK5, plan T5).
export async function createClient(tx: Tx, client: NewClient): Promise<Result<string, never>> {
  const id = await insertClient(tx, client);
  await recordAudit(tx, { action: "client.created", actor: "owner", entityId: id, before: null, after: null });
  return ok(id);
}

// Clients are never deleted (M-6/AK3), so a card found here still exists when the transaction commits.
export async function clientExists(tx: Tx, id: string): Promise<Result<null, ClientError>> {
  if (!ClientId.safeParse(id).success) return fail("CLIENT_NOT_FOUND");
  return (await exists(tx, id)) ? ok(null) : fail("CLIENT_NOT_FOUND");
}

// Cards with the same phone or name as the given contacts (M-6/AK6): the owner's own booking asks for a choice when
// there are any, as the confirmation does (M-6/AK1). Read in the caller's transaction.
export async function matchingClients(tx: Tx, person: { name: string; phone: string }): Promise<Result<string[], never>> {
  return ok(await findMatchingIn(tx, person.name, person.phone));
}
