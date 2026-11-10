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
