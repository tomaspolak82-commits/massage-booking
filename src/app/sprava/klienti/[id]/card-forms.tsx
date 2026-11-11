"use client";

import { useActionState } from "react";
import type { ClientNote } from "@/modules/clients";
import { texts } from "@/texts/cs";
import { type AdminFormState, addNoteAction, deleteClientAction, deleteNoteAction, updateClientAction, updateNoteAction } from "../../admin-actions";
import { FormMessage } from "../../form-message";

const initial: AdminFormState = { status: "idle" };

type EditableClient = { id: string; version: number; name: string; phone: string; address: string };

// M-6/AK4: the contacts of the card, sent with the version the page showed; after an error the fields show what was
// sent (React resets a form to its default values). After a refusal because the card changed meanwhile they show the
// card as it is now, with its new version: the old values with the new version would overwrite the other change
// unseen (Codex review of phase 7). The key renders the fields anew when the version changes.
export function ContactsForm({ client }: { client: EditableClient }) {
  const [state, action, pending] = useActionState(updateClientAction, initial);
  const t = texts.admin.clients;
  const sent = state.status === "error" && state.code !== "CLIENT_STALE" ? state.values : null;
  const value = (name: "name" | "phone" | "address") => (sent ? (sent[name] ?? "") : client[name]);
  return (
    <form key={client.version} action={action} aria-label={t.contactsHeading}>
      <FormMessage state={state} />
      <input type="hidden" name="clientId" value={client.id} />
      <input type="hidden" name="version" value={client.version} />
      <p>
        <label htmlFor="client-name">{t.name}</label>
        <input id="client-name" name="name" required maxLength={100} defaultValue={value("name")} />
      </p>
      <p>
        <label htmlFor="client-phone">{t.phone}</label>
        <input id="client-phone" name="phone" type="tel" required defaultValue={value("phone")} />
      </p>
      <p>
        <label htmlFor="client-address">{t.address}</label>
        <input id="client-address" name="address" maxLength={200} aria-describedby="client-address-hint" defaultValue={value("address")} />
        <span id="client-address-hint">{t.addressHint}</span>
      </p>
      <button type="submit" disabled={pending}>
        {t.saveContacts}
      </button>
    </form>
  );
}

// M-6/AK5: a new note, its date of the massage today unless changed. After saving, React empties the form.
export function NewNoteForm({ clientId, today }: { clientId: string; today: string }) {
  const [state, action, pending] = useActionState(addNoteAction, initial);
  const t = texts.admin.clients;
  const sent = state.status === "error" ? state.values : null;
  return (
    <form action={action} aria-labelledby="new-note-heading">
      <h3 id="new-note-heading">{t.newNoteHeading}</h3>
      <FormMessage state={state} />
      <input type="hidden" name="clientId" value={clientId} />
      <p>
        <label htmlFor="new-note-date">{t.noteDate}</label>
        <input id="new-note-date" name="noteDate" type="date" required defaultValue={sent?.noteDate ?? today} />
      </p>
      <p>
        <label htmlFor="new-note-text">{t.noteText}</label>
        <textarea id="new-note-text" name="text" required maxLength={2000} defaultValue={sent?.text ?? ""} />
      </p>
      <button type="submit" disabled={pending}>
        {t.addNote}
      </button>
    </form>
  );
}

// M-6/AK5: one note, edited or deleted in the version the page showed. After a refusal because the note changed
// meanwhile the fields show it as it is now, with its new version (as ContactsForm).
export function NoteForms({ note }: { note: ClientNote }) {
  const [saved, save, saving] = useActionState(updateNoteAction, initial);
  const [deleted, remove, deleting] = useActionState(deleteNoteAction, initial);
  const t = texts.admin.clients;
  const sent = saved.status === "error" && saved.code !== "NOTE_STALE" ? saved.values : null;
  const field = (name: string) => `note-${note.id}-${name}`;
  return (
    <>
      <form key={note.version} action={save} aria-label={t.saveNote}>
        <FormMessage state={saved} />
        <input type="hidden" name="noteId" value={note.id} />
        <input type="hidden" name="version" value={note.version} />
        <p>
          <label htmlFor={field("date")}>{t.noteDate}</label>
          <input id={field("date")} name="noteDate" type="date" required defaultValue={sent?.noteDate ?? note.noteDate} />
        </p>
        <p>
          <label htmlFor={field("text")}>{t.noteText}</label>
          <textarea id={field("text")} name="text" required maxLength={2000} defaultValue={sent?.text ?? note.text} />
        </p>
        <button type="submit" disabled={saving || deleting}>
          {t.saveNote}
        </button>
      </form>
      <form action={remove} aria-label={t.deleteNote}>
        {deleted.status === "error" && <FormMessage state={deleted} />}
        <input type="hidden" name="noteId" value={note.id} />
        <input type="hidden" name="version" value={note.version} />
        <button type="submit" disabled={saving || deleting}>
          {t.deleteNote}
        </button>
      </form>
    </>
  );
}

// M-6/AK8: deleting a client without bookings, shown only then. The first sending asks and says how many notes go
// with it; "Smazat natrvalo" sends the server's fingerprint back. A card or note changed meanwhile asks again.
export function DeleteClientForm({ clientId }: { clientId: string }) {
  const [state, action, pending] = useActionState(deleteClientAction, initial);
  const t = texts.admin.clients;
  return (
    <form action={action} aria-labelledby="delete-client-heading">
      <h2 id="delete-client-heading">{t.deleteHeading}</h2>
      <p>{t.deleteIntro}</p>
      <FormMessage state={state} />
      {state.status === "confirm" && <p role="alert">{t.deleteWarning(state.noteCount ?? 0)}</p>}
      <input type="hidden" name="clientId" value={clientId} />
      <button type="submit" disabled={pending}>
        {t.delete}
      </button>
      {state.status === "confirm" && (
        <button type="submit" name="confirm" value={state.fingerprint} disabled={pending}>
          {t.deleteAnyway}
        </button>
      )}
    </form>
  );
}
