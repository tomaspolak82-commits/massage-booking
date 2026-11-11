import { z } from "zod";

// Clients module: the owner's card file (spec M-6). What other parts of the app may see (docs/architecture.md).
export type ClientSummary = { id: string; name: string; phone: string };

// The client a booking goes to when the owner confirms or writes it (M-6/AK1, AK6): a new card made from the
// booking's name, phone and address, or an existing card. Nothing is ever chosen by the phone alone (M-6/AK2).
export const ClientChoice = z.union([z.literal("new"), z.uuid()]);
export type ClientChoice = z.infer<typeof ClientChoice>;

// The choice offered for each of the given people (M-6/AK1): every client in Czech alphabetical order, and for the
// n-th person the IDs of clients with the same phone or the same name (case and accents aside), in that order.
export type ClientChoices = { clients: ClientSummary[]; suggested: string[][] };

// Contacts of a new card; the booking has already checked them (R-08, R-09).
export type NewClient = { name: string; phone: string; address: string | null };

export type ClientError = "CLIENT_NOT_FOUND";

// A private note about a massage (M-6/AK5): its own date of the massage, no link to a booking (question 90).
export type ClientNote = { id: string; noteDate: string; text: string; version: number };

// The client's card (M-6/AK4, AK5): contacts with the version the edit form sends back, and the notes, newest first.
// The booking history comes from the bookings module; src/app puts the two together (plan phase 7, T1).
export type ClientCard = {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  version: number;
  notes: ClientNote[];
};

// Czech phone number as in the booking (R-08): optional +420, then nine digits, the first not 0, spaces between groups.
const CzechPhone = z.string().trim().regex(/^(\+420 ?)?[1-9][0-9]{2} ?[0-9]{3} ?[0-9]{3}$/);

const Version = z.coerce.number().int().min(1);

// Editing the contacts of a card (M-6/AK4): name and phone as in the booking (R-08, R-09); the address is optional,
// an empty one removes it, a filled one has 5 to 200 characters (checked by CardAddress).
export const ClientContactsInput = z.object({
  name: z.string().trim().min(1).max(100),
  phone: CzechPhone,
  address: z.string().trim(),
});
export const CardAddress = z.string().min(5).max(200);

// A note's fields (M-6/AK5): the date of the massage and 1 to 2 000 characters of text.
export const NoteInput = z.object({
  noteDate: z.iso.date(),
  text: z.string().trim().min(1).max(2000),
});

export const VersionInput = z.object({ version: Version });

export type UpdateClientError =
  | "NOT_LOGGED_IN"
  | "CLIENT_NOT_FOUND"
  | "INVALID_INPUT" // the name is empty or longer than 100 characters (R-09)
  | "INVALID_PHONE" // not a Czech phone number (R-08)
  | "INVALID_CLIENT_ADDRESS" // filled, but shorter than 5 or longer than 200 characters (M-6/AK4)
  | "CLIENT_STALE"; // the card changed since the form was opened (M-6/AK4)

export type NoteError =
  | "NOT_LOGGED_IN"
  | "CLIENT_NOT_FOUND"
  | "NOTE_NOT_FOUND"
  | "INVALID_INPUT" // no valid date, or the text is empty or longer than 2 000 characters (M-6/AK5)
  | "NOTE_STALE"; // the note changed since the form was opened

// Deleting a client without bookings (spec M-6/AK8, plan phase 9): the first sending deletes nothing and says how
// many notes go with the card, with a fingerprint of the card and its notes in their versions; sending it back
// deletes them. A changed card or note asks again.
export type DeleteClientOutcome = { status: "deleted" } | { status: "needs_confirmation"; noteCount: number; fingerprint: string };

export type DeleteClientError =
  | "NOT_LOGGED_IN"
  | "CLIENT_NOT_FOUND"
  | "CLIENT_HAS_BOOKINGS"; // a booking, also a cancelled one, points to the card (foreign key; spec chapter 15, point 1)
