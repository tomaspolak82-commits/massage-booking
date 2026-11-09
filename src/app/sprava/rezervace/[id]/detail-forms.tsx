"use client";

import { useActionState } from "react";
import { texts } from "@/texts/cs";
import { type AdminFormState, cancelBookingAction, confirmFromDetailAction } from "../../admin-actions";
import { FormMessage } from "../../form-message";

const initial: AdminFormState = { status: "idle" };

// Both forms send the version of the shown booking; a booking changed meanwhile is refused (M-3/AK8).
export function ConfirmFromDetail({ id, version, name }: { id: string; version: number; name: string }) {
  const [state, action, pending] = useActionState(confirmFromDetailAction, initial);
  return (
    <form action={action}>
      {state.status === "error" && <FormMessage state={state} />}
      <input type="hidden" name="bookingId" value={id} />
      <input type="hidden" name="version" value={version} />
      <button type="submit" disabled={pending} aria-label={`${texts.admin.confirm}: ${name}`}>
        {texts.admin.confirm}
      </button>
    </form>
  );
}

// M-3/AK5: the owner chooses why she cancels; nothing is chosen beforehand.
export function CancelForm({ id, version }: { id: string; version: number }) {
  const [state, action, pending] = useActionState(cancelBookingAction, initial);
  const t = texts.admin.detail;
  return (
    <form action={action} aria-labelledby="cancel-heading">
      <h2 id="cancel-heading">{t.cancelHeading}</h2>
      {state.status === "error" && <FormMessage state={state} />}
      <input type="hidden" name="bookingId" value={id} />
      <input type="hidden" name="version" value={version} />
      <fieldset>
        <legend>{t.cancelReason}</legend>
        <label>
          <input type="radio" name="cancelledBy" value="client" required /> {t.cancelReasons.client}
        </label>
        <label>
          <input type="radio" name="cancelledBy" value="owner" required /> {t.cancelReasons.owner}
        </label>
      </fieldset>
      <button type="submit" disabled={pending}>
        {t.cancel}
      </button>
    </form>
  );
}
