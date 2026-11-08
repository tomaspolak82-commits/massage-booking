import { texts } from "@/texts/cs";
import type { AdminFormState } from "./admin-actions";

// Result of an owner's form: "Uloženo." or the error, read out by screen readers (N-2 in phase 8).
export function FormMessage({ state }: { state: AdminFormState }) {
  if (state.status === "saved") return <p role="status">{texts.services.saved}</p>;
  if (state.status === "error") return <p role="alert">{texts.adminErrors[state.code]}</p>;
  return null;
}
