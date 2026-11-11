import "server-only";
import { z } from "zod";
import type { Tx } from "@/db/transaction";
import { recordAudit } from "@/modules/audit";
import { requireOwner } from "@/modules/auth";
import { fail, ok, type Result } from "@/shared/result";
import {
  CardAddress,
  type ClientCard,
  type ClientChoices,
  ClientContactsInput,
  type ClientError,
  type ClientSummary,
  type DeleteClientError,
  type DeleteClientOutcome,
  type NewClient,
  type NoteError,
  NoteInput,
  type UpdateClientError,
  VersionInput,
} from "./contracts";
import {
  exists,
  findAll,
  findCard,
  findMatching,
  findMatchingIn,
  findNotes,
  insertClient,
  insertNote,
  lockCard,
  lockNote,
  lockNotesOf,
  removeCard,
  removeNote,
  saveContacts,
  saveNote,
  withTransaction,
} from "./db/repository";
import { normalizePhone } from "./domain/phone";

const ClientId = z.uuid();
const NoteId = z.uuid();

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

// The list of the card file (M-6/AK3): every client in Czech alphabetical order with the phone, no paging.
export async function clientList(sessionToken: string | undefined): Promise<Result<ClientSummary[], "NOT_LOGGED_IN">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  return ok(await findAll());
}

// One card with its notes (M-6/AK4, AK5). Read in one transaction, so contacts and notes belong together.
export async function clientCard(
  sessionToken: string | undefined,
  clientId: string,
): Promise<Result<ClientCard, "NOT_LOGGED_IN" | "CLIENT_NOT_FOUND">> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!ClientId.safeParse(clientId).success) return fail("CLIENT_NOT_FOUND");
  return withTransaction(async (tx): Promise<Result<ClientCard, "CLIENT_NOT_FOUND">> => {
    const card = await findCard(tx, clientId);
    if (!card) return fail("CLIENT_NOT_FOUND");
    return ok({ ...card, notes: await findNotes(tx, clientId) });
  });
}

const CONTACT_FIELDS = ["name", "phone", "address"] as const;

// Editing the contacts of a card (M-6/AK4). Only in the version the form showed: of two edits sent at once the second
// is refused. The bookings keep their own contacts (M-6/AK2). The audit names the changed fields only (L-1).
// Nothing changed = nothing saved, no audit entry.
export async function updateClient(
  sessionToken: string | undefined,
  input: { clientId: string; version: unknown; name: unknown; phone: unknown; address: unknown },
): Promise<Result<null, UpdateClientError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!ClientId.safeParse(input.clientId).success) return fail("CLIENT_NOT_FOUND");
  const version = VersionInput.safeParse(input);
  if (!version.success) return fail("CLIENT_STALE");
  const parsed = ClientContactsInput.safeParse({ name: input.name, phone: input.phone, address: input.address ?? "" });
  if (!parsed.success) {
    return fail(parsed.error.issues.some((issue) => issue.path[0] === "phone") ? "INVALID_PHONE" : "INVALID_INPUT");
  }
  const address = parsed.data.address === "" ? null : parsed.data.address;
  if (address !== null && !CardAddress.safeParse(address).success) return fail("INVALID_CLIENT_ADDRESS");
  const values = { name: parsed.data.name, phone: normalizePhone(parsed.data.phone), address };

  return withTransaction(async (tx): Promise<Result<null, UpdateClientError>> => {
    const card = await lockCard(tx, input.clientId);
    if (!card) return fail("CLIENT_NOT_FOUND");
    if (card.version !== version.data.version) return fail("CLIENT_STALE");
    const changed = CONTACT_FIELDS.filter((field) => card[field] !== values[field]);
    if (changed.length === 0) return ok(null);
    await saveContacts(tx, input.clientId, values);
    await recordAudit(tx, { action: "client.updated", actor: "owner", entityId: input.clientId, before: null, after: { changed: changed.join(",") } });
    return ok(null);
  });
}

// A new note on a card (M-6/AK5). The audit entry belongs to the client and names the note by ID and its date of the
// massage; the text never goes there (L-1), so the client's audit filter finds deleted notes too (L-3/AK2).
export async function addNote(
  sessionToken: string | undefined,
  input: { clientId: string; noteDate: unknown; text: unknown },
): Promise<Result<null, NoteError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!ClientId.safeParse(input.clientId).success) return fail("CLIENT_NOT_FOUND");
  const parsed = NoteInput.safeParse(input);
  if (!parsed.success) return fail("INVALID_INPUT");

  return withTransaction(async (tx): Promise<Result<null, NoteError>> => {
    // exists() holds the card until the commit, so a deletion sent meanwhile waits (M-6/AK8).
    if (!(await exists(tx, input.clientId))) return fail("CLIENT_NOT_FOUND");
    const noteId = await insertNote(tx, { clientId: input.clientId, ...parsed.data });
    await recordAudit(tx, { action: "note.created", actor: "owner", entityId: input.clientId, before: null, after: { noteId, noteDate: parsed.data.noteDate } });
    return ok(null);
  });
}

// Editing a note (M-6/AK5), only in the version the form showed. The audit says whether the text changed, never what
// it says. Nothing changed = nothing saved.
export async function updateNote(
  sessionToken: string | undefined,
  input: { noteId: string; version: unknown; noteDate: unknown; text: unknown },
): Promise<Result<null, NoteError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!NoteId.safeParse(input.noteId).success) return fail("NOTE_NOT_FOUND");
  const version = VersionInput.safeParse(input);
  if (!version.success) return fail("NOTE_STALE");
  const parsed = NoteInput.safeParse(input);
  if (!parsed.success) return fail("INVALID_INPUT");

  return withTransaction(async (tx): Promise<Result<null, NoteError>> => {
    const note = await lockNote(tx, input.noteId);
    if (!note) return fail("NOTE_NOT_FOUND");
    if (note.version !== version.data.version) return fail("NOTE_STALE");
    const textChanged = note.text !== parsed.data.text;
    if (!textChanged && note.noteDate === parsed.data.noteDate) return ok(null);
    await saveNote(tx, input.noteId, parsed.data);
    await recordAudit(tx, {
      action: "note.updated",
      actor: "owner",
      entityId: note.clientId,
      before: { noteId: input.noteId, noteDate: note.noteDate },
      after: { noteId: input.noteId, noteDate: parsed.data.noteDate, ...(textChanged ? { changed: "text" } : {}) },
    });
    return ok(null);
  });
}

// Deleting a note for good (M-6/AK5), only in the version the form showed. The audit keeps its ID and date only.
export async function deleteNote(
  sessionToken: string | undefined,
  input: { noteId: string; version: unknown },
): Promise<Result<null, NoteError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!NoteId.safeParse(input.noteId).success) return fail("NOTE_NOT_FOUND");
  const version = VersionInput.safeParse(input);
  if (!version.success) return fail("NOTE_STALE");

  return withTransaction(async (tx): Promise<Result<null, NoteError>> => {
    const note = await lockNote(tx, input.noteId);
    if (!note) return fail("NOTE_NOT_FOUND");
    if (note.version !== version.data.version) return fail("NOTE_STALE");
    await removeNote(tx, input.noteId, note.version);
    await recordAudit(tx, { action: "note.deleted", actor: "owner", entityId: note.clientId, before: { noteId: input.noteId, noteDate: note.noteDate }, after: null });
    return ok(null);
  });
}

// Deleting a client without bookings for good, with all notes (spec M-6/AK8, plan phase 9, T3, T4). The first sending
// deletes nothing and returns how many notes go with it and a fingerprint of the card and its notes in their
// versions; only that fingerprint deletes, so a card or note changed meanwhile asks again (Codex 2026-11-11). The
// card is locked (FOR UPDATE), the notes too, so an edit, a new note or a booking pointing to the card waits or is
// waited for. Whether the client has bookings decides the database (foreign key from bookings), the clients module
// never reads them (A-6). One `client.deleted` with the number of notes, no contacts and no text (L-1).
export async function deleteClient(
  sessionToken: string | undefined,
  input: { clientId: string; confirm?: unknown },
): Promise<Result<DeleteClientOutcome, DeleteClientError>> {
  const owner = await requireOwner(sessionToken);
  if (!owner.ok) return fail(owner.error);
  if (!ClientId.safeParse(input.clientId).success) return fail("CLIENT_NOT_FOUND");

  return withTransaction(async (tx): Promise<Result<DeleteClientOutcome, DeleteClientError>> => {
    const card = await lockCard(tx, input.clientId);
    if (!card) return fail("CLIENT_NOT_FOUND");
    const notes = await lockNotesOf(tx, input.clientId);
    const expected = JSON.stringify({ operation: "deleteClient", clientId: input.clientId, version: card.version, notes: notes.map((note) => [note.id, note.version]) });
    if (input.confirm !== expected) return ok({ status: "needs_confirmation", noteCount: notes.length, fingerprint: expected });
    if ((await removeCard(tx, input.clientId)) === "has_bookings") return fail("CLIENT_HAS_BOOKINGS");
    await recordAudit(tx, { action: "client.deleted", actor: "owner", entityId: input.clientId, before: { noteCount: String(notes.length) }, after: null });
    return ok({ status: "deleted" });
  });
}

// --- For api.ts of bookings only (docs/architecture.md, "Kartotéka"): called in the booking's transaction under
// the availability lock, so the card and the booking are saved together or not at all.

// A new card from the booking's contacts; the audit entry names the client by ID only (L-1, M-6/AK5, plan T5).
export async function createClient(tx: Tx, client: NewClient): Promise<Result<string, never>> {
  const id = await insertClient(tx, client);
  await recordAudit(tx, { action: "client.created", actor: "owner", entityId: id, before: null, after: null });
  return ok(id);
}

// The card is held (FOR KEY SHARE) until the booking's transaction ends, so it cannot be deleted before the booking
// points to it; a card deleted just before is not found (M-6/AK8, plan phase 9, T3).
export async function clientExists(tx: Tx, id: string): Promise<Result<null, ClientError>> {
  if (!ClientId.safeParse(id).success) return fail("CLIENT_NOT_FOUND");
  return (await exists(tx, id)) ? ok(null) : fail("CLIENT_NOT_FOUND");
}

// Cards with the same phone or name as the given contacts (M-6/AK6): the owner's own booking asks for a choice when
// there are any, as the confirmation does (M-6/AK1). Read in the caller's transaction.
export async function matchingClients(tx: Tx, person: { name: string; phone: string }): Promise<Result<string[], never>> {
  return ok(await findMatchingIn(tx, person.name, person.phone));
}
