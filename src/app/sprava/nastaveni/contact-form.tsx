"use client";

import { useActionState } from "react";
import { texts } from "@/texts/cs";
import { type AdminFormState, saveContactAction } from "../admin-actions";
import { FormMessage } from "../form-message";

const initial: AdminFormState = { status: "idle" };

// Phone number clients see on the confirmation (spec M-8/AK4, F-6/AK2).
export function ContactForm({ phone }: { phone: string }) {
  const [state, action, pending] = useActionState(saveContactAction, initial);
  const t = texts.settings;

  return (
    <form action={action} aria-labelledby="contact-heading">
      <h2 id="contact-heading">{t.contactHeading}</h2>
      <FormMessage state={state} />
      <p>
        <label htmlFor="contactPhone">{t.contactPhone}</label>
        {/* After an error the field shows what was sent (React resets the form to its default values). */}
        <input id="contactPhone" name="phone" type="tel" required defaultValue={state.status === "error" ? (state.values.phone ?? "") : phone} />
      </p>
      <button type="submit" disabled={pending}>
        {t.save}
      </button>
    </form>
  );
}
